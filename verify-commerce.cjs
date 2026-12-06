/* Run after build_and_start: node --experimental-strip-types scripts/verify-commerce.cjs */
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const dotenv = require('dotenv');
dotenv.config({ path: '.env.local', quiet: true });
dotenv.config({ path: '.env', quiet: true });
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin@123';

const BASE = 'http://127.0.0.1:3000';
const fixtures = { products: [], orders: [], customizations: [] };
const checks = [];
const errors = [];
let browser;
const record = label => { checks.push(label); console.log('PASS', label); };
const saveFixtures = () => fs.writeFileSync('artifacts/commerce-fixtures.json', JSON.stringify(fixtures));
async function api(path, options = {}) {
  const res = await fetch(BASE + path, options);
  return { status: res.status, data: await res.json() };
}
const body = value => ({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });

async function run() {
  fs.mkdirSync('artifacts', { recursive: true });
  const catalog = (await api('/api/catalog')).data;
  assert.equal(catalog.categories.length, 14);
  const original = catalog.products.find(p => p.categorySlug === 'tshirts');
  assert(original);
  browser = await chromium.launch({ headless: true, args: ['--no-sandbox'] });
  const context = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  await context.addInitScript(() => { sessionStorage.setItem('pp_loaded', '1'); localStorage.setItem('pp_welcome_v2', '1'); localStorage.setItem('pp_theme', 'light'); });
  const page = await context.newPage();
  page.setDefaultTimeout(18000);
  page.on('pageerror', e => errors.push(e.message));
  page.on('response', async r => {
    if (r.url().endsWith('/api/customizations') && r.request().method() === 'POST' && r.ok()) {
      const j = await r.json(); fixtures.customizations.push(j.item.id); saveFixtures();
    }
  });

  for (const category of catalog.categories) {
    const p = catalog.products.find(x => x.categorySlug === category.slug);
    assert(p, category.slug);
    await page.goto(BASE + '/product/' + p.id, { waitUntil: 'domcontentloaded' });
    await page.getByRole('heading', { name: p.name, exact: true }).waitFor();
    const input = page.getByRole('spinbutton', { name: 'Quantity', exact: true });
    await expect(input).toHaveValue(String(p.moq));
    await expect(page.getByRole('button', { name: 'Decrease quantity', exact: true })).toBeDisabled();
    const text = 'LIVE ' + category.name.slice(0, 14);
    await page.getByLabel('Text on product', { exact: true }).fill(text);
    await expect(page.locator('.gallery-stage .flip-front .live-print-text')).toHaveText(text);
    if (p.colors.length > 1) {
      await page.locator('.config-color').nth(1).click();
      await expect(page.locator('.gallery-stage .flip-front [data-preview-color]')).toHaveAttribute('data-preview-color', p.colors[1]);
    }
    if (p.sizes.length > 1) {
      await page.locator('.config-size').nth(1).click();
      await expect(page.locator('.gallery-stage .flip-front .live-size-label')).toContainText(p.sizes[1]);
    }
    const tierButtons = page.locator('.quantity-tier');
    await tierButtons.nth(1).click();
    await expect(input).toHaveValue(String(p.moq * 2));
    const unit = Math.round(p.basePrice * .95);
    await expect(page.locator('.config-total')).toHaveText('₹' + (unit * p.moq * 2).toLocaleString('en-IN'));
    if (p.unitLabel === 'set') await expect(page.locator('.config-price-caption')).toContainText(`${p.moq * 200} cards`);
    const viewportFits = await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth);
    assert(viewportFits, `Viewport overflow: ${category.slug}`);
  }
  record('All 14 category previews: text, colour, sizes, MOQ and quantity tiers');

  await page.goto(BASE + '/product/' + original.id, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: original.name, exact: true }).waitFor();
  await page.getByLabel('Text on product', { exact: true }).fill('MY BRAND');
  await page.locator('.config-color').nth(1).click();
  const imageData = await page.evaluate(() => { const c = document.createElement('canvas'); c.width = c.height = 160; const g = c.getContext('2d'); g.fillStyle = '#ff5d22'; g.beginPath(); g.arc(80, 80, 72, 0, Math.PI * 2); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = 'bold 50px sans-serif'; g.fillText('QA', 80, 98); return c.toDataURL(); });
  await page.locator('input[type="file"]').setInputFiles({ name: 'qa-logo.png', mimeType: 'image/png', buffer: Buffer.from(imageData.split(',')[1], 'base64') });
  await expect(page.locator('.gallery-stage .flip-front .live-artwork')).toBeVisible();
  await page.getByRole('spinbutton', { name: 'Quantity', exact: true }).fill('1');
  await page.getByLabel('Text on product', { exact: true }).focus();
  await expect(page.getByRole('spinbutton', { name: 'Quantity', exact: true })).toHaveValue(String(original.moq));
  await page.locator('.quantity-tier').nth(1).click();
  await page.getByRole('button', { name: 'Expand live preview', exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Expanded live product preview', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.screenshot({ path: 'artifacts/product-live-final.png' });
  await page.getByRole('button', { name: 'Add selected product to cart', exact: true }).click();
  await expect(page.locator('.cart-feedback')).toBeVisible();
  await expect(page.locator('.cart-feedback')).toContainText('Added to your cart');
  assert(fixtures.customizations.length > 0, 'Design saved on server');
  await page.screenshot({ path: 'artifacts/cart-capsule.png' });
  await page.goto(BASE + '/cart', { waitUntil: 'domcontentloaded' });
  await expect(page.getByText(original.name, { exact: true })).toBeVisible();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(original.name, { exact: true })).toBeVisible();
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('pp_cart_v1')));
  assert.equal(stored[0].qty, original.moq * 2);
  assert.equal(stored[0].previewText, 'MY BRAND');
  assert.equal(stored[0].unitPrice, Math.round(original.basePrice * .95));
  assert(stored[0].artwork.startsWith('data:image/'));
  record('Logo upload, expanded preview, server design save, pill cart feedback and persistence');

  await page.goto(BASE + '/shop', { waitUntil: 'domcontentloaded' });
  await page.getByRole('button', { name: 'Quick view ' + original.name, exact: true }).click();
  const dialog = page.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const footer = await page.locator('.quick-view-footer').boundingBox();
  assert(footer && footer.y + footer.height <= 900, 'Quick-view cart action visible');
  await dialog.getByLabel('Text on product', { exact: true }).fill('QUICK VIEW');
  await expect(dialog.locator('.gallery-stage .flip-front .live-print-text')).toHaveText('QUICK VIEW');
  await page.screenshot({ path: 'artifacts/product-popup-final.png' });
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  record('Product quick-view popup, live editing and keyboard dismissal');

  await page.goto(BASE + '/product/' + original.id, { waitUntil: 'domcontentloaded' });
  await page.getByRole('heading', { name: original.name, exact: true }).waitFor();
  for (const w of [1024, 1280, 1366, 1536]) {
    await page.setViewportSize({ width: w, height: 768 });
    await page.waitForTimeout(180);
    const fit = await page.evaluate(() => { const r = document.querySelector('.product-buy-pill').getBoundingClientRect(); return document.documentElement.scrollWidth <= innerWidth && r.left >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; });
    assert(fit, `Product dock fits ${w}px`);
  }
  for (const w of [375, 390]) {
    await page.setViewportSize({ width: w, height: 844 });
    await page.waitForTimeout(180);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `Mobile fits ${w}`);
    const dock = await page.locator('.product-buy-pill').boundingBox();
    assert(dock.y + dock.height < 770, 'Buy capsule above mobile tabs');
  }
  await page.screenshot({ path: 'artifacts/product-mobile-final.png' });
  record('Responsive product / buy capsule: 375–1536px, no horizontal overflow');

  const unauthorized = await api('/api/admin/stats'); assert.equal(unauthorized.status, 401);
  assert.equal((await api('/api/admin/login', body({ password: 'incorrect-qa-password' }))).status, 401);
  const session = await api('/api/admin/login', body({ password: ADMIN_PASSWORD })); assert.equal(session.status, 200);
  const token = session.data.token;
  const adminHeaders = { 'Content-Type': 'application/json', 'x-admin-token': token };
  const postProduct = await api('/api/admin/products', { ...body({ name: 'QA ONLY ' + Date.now(), categoryId: original.categoryId, varietyId: original.varietyId, basePrice: original.basePrice, mrp: original.mrp, moq: original.moq, colors: original.colors, sizes: original.sizes, description: 'Automated verification fixture; removed by this script.' }), headers: adminHeaders });
  assert.equal(postProduct.status, 200); const fixture = postProduct.data.item; fixtures.products.push(fixture.id); saveFixtures();
  const bad = await api('/api/admin/products', { method: 'PATCH', headers: adminHeaders, body: JSON.stringify({ id: fixture.id, basePrice: -10 }) }); assert.equal(bad.status, 400);
  const below = await api('/api/orders', body({ phone: '9001230001', name: 'QA TEST', address: { line: 'QA test only', city: 'Haldwani', pin: '263139' }, items: [{ productId: fixture.id, qty: 1 }] })); assert.equal(below.status, 400);

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto(BASE + '/admin', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Admin password', { exact: true }).fill(ADMIN_PASSWORD);
  await page.getByRole('button', { name: 'Unlock dashboard', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Sales Dashboard', exact: true })).toBeVisible();
  await page.screenshot({ path: 'artifacts/admin-dashboard-final.png' });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: 'Sales Dashboard', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Products', exact: true }).click();
  await page.getByPlaceholder('Search products, orders, customers…').fill(fixture.name);
  const card = page.locator('form').filter({ hasText: fixture.name });
  await card.getByLabel('PRICE for ' + fixture.name, { exact: true }).fill(String(fixture.basePrice + 1));
  await card.getByRole('button', { name: 'Save changes', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Saved — live on store');
  const updated = (await api('/api/catalog')).data.products.find(p => p.id === fixture.id);
  assert.equal(updated.basePrice, fixture.basePrice + 1);
  await card.getByRole('button', { name: 'LIVE', exact: true }).click();
  await expect(card.getByRole('button', { name: 'HIDDEN', exact: true })).toBeVisible();
  assert(!(await api('/api/catalog')).data.products.some(p => p.id === fixture.id));
  await card.getByRole('button', { name: 'HIDDEN', exact: true }).click();
  await expect(card.getByRole('button', { name: 'LIVE', exact: true })).toBeVisible();
  record('Admin login persists; real product saves, invalid price rejection, visibility synced to storefront');

  const created = await api('/api/orders', body({ phone: '9001230001', name: 'QA TEST ONLY', paymentMethod: 'UPI', address: { line: 'QA test record', city: 'Haldwani', state: 'Uttarakhand', pin: '263139' }, items: [{ productId: fixture.id, qty: fixture.moq, color: fixture.colors[0], size: fixture.sizes[0] }] }));
  assert.equal(created.status, 200); const order = created.data.order; fixtures.orders.push(order.id); saveFixtures();
  await page.getByRole('button', { name: 'Refresh', exact: true }).click();
  await page.getByPlaceholder('Search products, orders, customers…').fill(order.orderNumber);
  await page.getByRole('button', { name: 'Orders', exact: true }).click();
  await expect(page.getByText(order.orderNumber, { exact: true })).toBeVisible();
  const orderCard = page.locator('.admin-card').filter({ hasText: order.orderNumber });
  await orderCard.locator('select').first().selectOption('printing');
  await expect(page.getByRole('status')).toContainText('Order updated');
  const tracked = (await api('/api/orders/track?q=' + order.orderNumber)).data.items[0]; assert.equal(tracked.status, 'printing');
  const downloadPromise = page.waitForEvent('download'); await page.getByRole('button', { name: 'Create Report', exact: true }).click();
  const download = await downloadPromise; assert(download.suggestedFilename().endsWith('.csv'));
  await page.getByPlaceholder('Search products, orders, customers…').fill('');
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  await page.getByRole('button', { name: 'Publish to store', exact: true }).click();
  await expect(page.getByRole('status')).toContainText('Settings published');
  await page.getByRole('button', { name: 'Logout', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Admin login', exact: true })).toBeVisible();
  record('Orders update to tracking, CSV report downloads, settings publish and logout');
  assert.deepEqual(errors, []);
  record('No browser JavaScript errors');
}

(async () => {
  let failure;
  try { await run(); } catch (e) { failure = e; console.error('FAIL', e); }
  finally {
    await browser?.close();
    // Deliberately limited to IDs that THIS test created. No table-wide deletion.
    const { db, pool } = await import('../src/db/index.ts');
    const schema = await import('../src/db/schema.ts');
    const { inArray } = require('drizzle-orm');
    for (const table of ['orders', 'customizations', 'products']) {
      if (fixtures[table].length) await db.delete(schema[table]).where(inArray(schema[table].id, fixtures[table]));
    }
    await pool.end();
    console.log('Only QA fixture IDs removed:', JSON.stringify(fixtures));
    fs.writeFileSync('artifacts/commerce-verification.json', JSON.stringify({ checks, errors, fixtureCleanup: fixtures, success: !failure }, null, 2));
  }
  if (failure) process.exit(1);
})();
