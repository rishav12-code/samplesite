import { Hero, CategoryGrid, Bestsellers, CustomizeCTA, PromiseSection, Reviews, TrustedBy, MobileHome } from "@/components/home-sections";
import { db } from "@/db";

export const dynamic = "force-dynamic";

async function getData() {
  try {
    const res = await fetch(`${process.env.NEXT_PUBLIC_BASE_URL ?? ""}/api/catalog`, { cache: "no-store" }).catch(() => null);
    // fallback: direct DB not available at build; use fetch relative in client? For SSR, call API via absolute fails — instead return empty and let client hydrate
    if (res && res.ok) return await res.json();
  } catch {}
  return { categories: [], products: [], settings: {} };
}

export default async function HomePage() {
  // SSR via internal fetch may fail during build — client sections fetch live. Pass empty; sections that need data fetch client-side.
  // To keep first paint rich, we try DB directly:
  let categories: any[] = [];
  let products: any[] = [];
  try {
    const { categories: cT, varieties: vT, products: pT } = await import("@/db/schema");
    const { asc } = await import("drizzle-orm");
    const cats = await db.select().from(cT).orderBy(asc(cT.sort)).catch(() => [] as any[]);
    const vars = await db.select().from(vT).catch(() => [] as any[]);
    const prods = await db.select().from(pT).catch(() => [] as any[]);
    categories = (cats as any[]).filter((c: any) => c.active).map((c: any) => {
      const vv = (vars as any[]).filter((v: any) => v.categoryId === c.id);
      const pp = (prods as any[]).filter((p: any) => p.categoryId === c.id && p.active);
      return { ...c, productCount: `${pp.length} products`, varietyCount: vv.length, varieties: vv };
    });
    products = (prods as any[]).filter((p: any) => p.active).map((p: any) => {
      const c = (cats as any[]).find((x: any) => x.id === p.categoryId);
      const v = (vars as any[]).find((x: any) => x.id === p.varietyId);
      return { ...p, categorySlug: c?.slug ?? "", categoryName: c?.name ?? "", varietyName: v?.name ?? "", varietySlug: v?.slug ?? "" };
    });
  } catch {}

  return (
    <>
      <MobileHome categories={categories} products={products} />
      <Hero />
      <div className="hidden lg:block">
        <CategoryGrid categories={categories} />
        <Bestsellers products={products} />
      </div>
      <TrustedBy />
      <CustomizeCTA />
      <PromiseSection />
      <Reviews />
      <LiveHydrator />
    </>
  );
}

import { Hydrator } from "./hydrator";
function LiveHydrator() {
  return <Hydrator />;
}
