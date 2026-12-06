"use client";

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Package, Truck, Check, Search } from "lucide-react";
import { formatINR } from "@/lib/catalog-data";

const STAGES = ["placed", "confirmed", "printing", "shipped", "delivered"];

function TrackInner() {
  const sp = useSearchParams();
  const [q, setQ] = useState(sp.get("q") ?? "");
  const [items, setItems] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);

  const search = async (val?: string) => {
    const query = (val ?? q).trim();
    if (!query) return;
    setLoading(true);
    try {
      const r = await fetch(`/api/orders/track?q=${encodeURIComponent(query)}`);
      const j = await r.json();
      setItems(j.items ?? []);
    } finally { setLoading(false); }
  };

  useEffect(() => {
    const preset = sp.get("q");
    if (preset) { setQ(preset); search(preset); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="pp-page mx-auto max-w-3xl px-5 pt-[150px] md:pt-[130px]">
      <p className="text-[11px] font-black tracking-[0.3em] text-[#B85C2F]">LIVE TRACKING</p>
      <h1 className="pp-page-title mt-1 font-display text-[clamp(32px,5vw,54px)]">Where&apos;s my <span className="italic text-[#B85C2F]">print?</span></h1>
      <div className="mt-5 flex h-14 items-center gap-2 rounded-full border border-black/15 bg-white px-2 pl-5">
        <Search size={18} className="opacity-40" />
        <input value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && search()} placeholder="Order number (PP-…) or 10-digit phone" className="w-full bg-transparent text-sm font-bold outline-none" />
        <button onClick={() => search()} className="h-11 shrink-0 rounded-full bg-[#141210] px-6 text-sm font-black text-white">{loading ? "…" : "Track"}</button>
      </div>

      <div className="mt-6 flex flex-col gap-4">
        {items.length === 0 && !loading ? (
          <div className="rounded-[24px] border border-dashed border-black/20 bg-white p-10 text-center">
            <Package size={36} className="mx-auto opacity-20" />
            <p className="mt-2 text-sm font-bold text-black/50">Enter your order number or phone to see live status.</p>
            <p className="text-[12px] text-black/35">Example: PP-20260101-1234</p>
          </div>
        ) : null}
        {items.map((o) => {
          const stageIdx = Math.max(0, STAGES.indexOf(o.status));
          return (
            <div key={o.id} className="overflow-hidden rounded-[24px] border border-[#E9DFCC] bg-white">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-[#141210] px-6 py-4 text-white">
                <p className="text-[15px] font-black">{o.orderNumber}</p>
                <p className="rounded-full bg-[#FF8A1E] px-3 py-1 text-[11px] font-black text-black uppercase">{o.status} • {o.paymentStatus}</p>
              </div>
              <div className="p-6">
                <div className="flex items-center">
                  {STAGES.map((s, i) => (
                    <div key={s} className="flex flex-1 items-center last:flex-none">
                      <div className="flex flex-col items-center">
                        <span className={`grid h-9 w-9 place-items-center rounded-full ${i <= stageIdx ? "bg-[#141210] text-white" : "bg-[#EFE7D6] text-black/35"}`}>
                          {i < stageIdx ? <Check size={16} /> : i === 0 ? <Package size={16} /> : i === 3 ? <Truck size={16} /> : <span className="h-2 w-2 rounded-full bg-current" />}
                        </span>
                        <span className={`mt-1 text-[10px] font-black uppercase ${i <= stageIdx ? "text-black" : "text-black/30"}`}>{s}</span>
                      </div>
                      {i < STAGES.length - 1 ? <span className={`mx-1 mb-5 h-[3px] flex-1 rounded-full ${i < stageIdx ? "bg-[#141210]" : "bg-[#EFE7D6]"}`} /> : null}
                    </div>
                  ))}
                </div>
                <div className="mt-4 space-y-1.5 border-t border-[#F0E7D3] pt-4 text-[13px] font-semibold text-black/60">
                  {(o.items ?? []).map((it: any, k: number) => (
                    <p key={k} className="flex justify-between gap-2"><span>{it.qty} × {it.name}{it.unitLabel === "set" ? ` (${it.qty * 100} cards)` : ""}</span><b className="text-black">{formatINR(it.total)}</b></p>
                  ))}
                  <p className="flex justify-between border-t border-[#F0E7D3] pt-2 text-[15px] font-black text-black">Total <span>{formatINR(o.total)}</span></p>
                  <p className="text-[12px]">Deliver to: {o.address?.line}, {o.address?.city} {o.address?.pin} • {o.phone}</p>
                  {o.paymentId ? <p className="text-[12px] text-green-700 font-bold">Paid via UPI • {o.paymentId}</p> : null}
                  <a href={`/invoice/${o.orderNumber}`} className="mt-2 inline-flex rounded-full bg-[#141210] px-5 py-2.5 text-[12px] font-black text-white">View / Download Invoice</a>
                </div>
              </div>
            </div>
          );
        })}
      </div>
      <div className="h-24" />
    </div>
  );
}

export default function TrackPage() {
  return (
    <Suspense fallback={<div className="pt-40 text-center font-bold">Loading tracker…</div>}>
      <TrackInner />
    </Suspense>
  );
}
