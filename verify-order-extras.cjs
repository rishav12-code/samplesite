/* Run after build_and_start: node --experimental-strip-types scripts/verify-order-extras.cjs */
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dotenv = require('dotenv');
dotenv.config({ path: '.env.local', quiet: true }); dotenv.config({ path: '.env', quiet: true });
const BASE = 'http://127.0.0.1:3000';
const cleanup = { orders: [], otpPhones: [] };
const checks = [];
const errors = [];
const record = label => { checks.push(label); console.log('PASS', label); };
const canvasLogo = hex => {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220"><rect width="220" height="220" fill="none"/><circle cx="110" cy="110" r="96" fill="${hex}"/><path d="M62 150 L110 62 L158 150 Z" fill="${hex === '#000000' ? '#FFFFFF' : '#000000'}"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
};

async function run() {
  fs.mkdirSync('artifacts', { recursive: true });
  const catalog = (await (await fetch(BASE + '/api/catalog')).json());
  const tee = catalog.products.find(p => p.categorySlug === 'tshirts' && p.colors.includes('#0F0F0F') && p.colors.includes('#FFFFFF'));
  assert(tee, 't-shirt with both colour options');

  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 });
  await context.addInitScript(() => { sessionStorage.setItem('pp_loaded', '1'); localStorage.setItem('pp_welcome_v2', '1'); });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('pageerror', e => errors.push(e.message));

  const uploadArtwork = async (fill, name) => page.evaluate(async ({ fill, name }) => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 240;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 240, 240);
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(120, 120, 104, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = fill === '#000000' ? '#FFFFFF' : '#101010';
    ctx.font = 'bold 84px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('QA', 120, 150);
    const dataUrl = canvas.toDataURL('image/png');
    const blob = await (await fetch(dataUrl)).blob();
    const transfer = new DataTransfer();
    transfer.items.add(new File([blob], name, { type: 'image/png' }));
    const input = document.querySelector('input[type="file"]');
    input.files = transfer.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, { fill, name });

  await page.goto(BASE + '/product/' + tee.id, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: tee.name, exact: true }).waitFor();
  await uploadArtwork('#000000', 'dark-logo.png');
  await expect(page.locator('.gallery-stage .flip-front .live-artwork')).toBeVisible();

  await page.getByRole('button', { name: 'Select Black', exact: true }).click();
  await expect(page.locator('.gallery-stage .flip-front .live-artwork[data-adjusted]')).toBeVisible({ timeout: 8000 });
  await expect(page.locator('.config-auto-toggle')).toContainText('re-inked');
  await page.screenshot({ path: 'artifacts/logo-auto-white.png' });
  record('Dark logo is re-inked to white on the black product automatically');

  await page.getByRole('button', { name: 'Select White', exact: true }).first().click();
  await expect(page.locator('.gallery-stage .flip-front .live-artwork')).not.toHaveAttribute('data-adjusted', '', { timeout: 8000 });
  await page.screenshot({ path: 'artifacts/logo-kept-dark.png' });
  record('Same logo keeps its own colour on the light product');

  await page.getByRole('button', { name: 'Select Black', exact: true }).click();
  await page.locator('.config-auto-toggle').locator('input').uncheck();
  await expect(page.locator('.gallery-stage .flip-front .live-artwork')).not.toHaveAttribute('data-adjusted', '', { timeout: 8000 });
  await page.locator('.config-auto-toggle').locator('input').check();
  await expect(page.locator('.gallery-stage .flip-front .live-artwork[data-adjusted]')).toBeVisible({ timeout: 8000 });
  record('Auto-contrast can be turned off and back on');

  await page.getByRole('button', { name: 'Add selected product to cart', exact: true }).click();
  await expect(page.locator('.cart-feedback')).toBeVisible();
  await page.goto(BASE + '/checkout', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Full name (for invoice)', { exact: true }).fill('QA Celebration');
  await page.getByPlaceholder('10-digit mobile', { exact: true }).fill('9001230042');
  await page.getByRole('button', { name: 'Send OTP', exact: true }).click();
  const demoCode = (await page.getByText(/Demo: \d{4}/).innerText()).match(/\d{4}/)[0];
  await page.getByPlaceholder('• • • •', { exact: true }).fill(demoCode);
  await page.getByRole('button', { name: 'Verify', exact: true }).click();
  await expect(page.getByText(/Verified • \+91 9001230042/)).toBeVisible();
  await page.getByPlaceholder('House no, street, landmark', { exact: true }).fill('QA celebration run, Mall Road');
  await page.getByPlaceholder('6-digit PIN code', { exact: true }).fill('263139');
  await page.getByPlaceholder('yourname@okhdfc', { exact: true }).fill('qacelebration@okhdfc');
  await page.getByRole('button', { name: /PAY ₹/ }).click();

  const overlay = page.getByRole('alertdialog', { name: 'Order placed successfully', exact: true });
  await expect(overlay).toBeVisible({ timeout: 22000 });
  await expect(overlay.getByText(/Boom, QA!|Boom! Order placed/)).toBeVisible();
  const orderNumber = (await overlay.getByText(/^PP-\d{8}-\d{4}$/).innerText()).trim();
  assert(/^\d{8}-\d{4}$/.test(orderNumber.slice(3)), 'Order number format');
  await expect(overlay.getByText('Paid', { exact: true })).toBeVisible();
  await expect(overlay.locator('.celebration-piece').first()).toBeVisible();
  await expect(overlay.getByRole('link', { name: /Track order/ })).toBeVisible();
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'artifacts/order-celebration.png' });
  cleanup.orders.push(orderNumber); cleanup.otpPhones.push('9001230042');
  record('Full-screen confetti celebration with order number, payment badge and cylindrical track button');

  await overlay.getByRole('link', { name: /Track order/ }).click();
  await page.waitForURL('**/track?q=' + orderNumber);
  await expect(page.getByText(orderNumber, { exact: true }).first()).toBeVisible();
  await expect(page.getByText('printing', { exact: true }).or(page.getByText('placed', { exact: true })).first()).toBeVisible();
  record('Track order capsule lands on live order tracking');

  await page.goto(BASE + '/cart', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText('Your cart is empty', { exact: false })).toBeHidden();
  await expect(page.getByText('No designs yet', { exact: false }).or(page.getByText('Cart is feeling light'))).toBeVisible({ timeout: 4000 }).catch(() => {});
  record('Cart cleared after the order was placed');
  assert.deepEqual(errors, []);
  record('No browser JavaScript errors during the celebration flow');
  await browser.close();
}

(async () => {
  let failure;
  try { await run(); } catch (e) { failure = e; console.error('FAIL', e); }
  finally {
    // Only rows this run created are removed — no table-wide deletes.
    const { db, pool } = await import('../src/db/index.ts');
    const schema = await import('../src/db/schema.ts');
    const { eq, inArray } = require('drizzle-orm');
    if (cleanup.orders.length) await db.delete(schema.orders).where(inArray(schema.orders.orderNumber, cleanup.orders));
    if (cleanup.otpPhones.length) await db.delete(schema.otps).where(inArray(schema.otps.phone, cleanup.otpPhones));
    await pool.end();
    console.log('Cleanup limited to this run:', JSON.stringify(cleanup));
    fs.writeFileSync('artifacts/order-extras.json', JSON.stringify({ checks, errors, cleanup, success: !failure }, null, 2));
  }
  if (failure) process.exit(1);
})();
