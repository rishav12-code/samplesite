"use client";
import { loadCatalog } from "@/lib/catalog-client";
import { useEffect } from "react";
export function Hydrator() {
  useEffect(() => {
    // warm the seed on first visit (ensures DB populated even if SSR skipped)
    loadCatalog().catch(() => {});
  }, []);
  return null;
}
