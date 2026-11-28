/** Regras puras da coleta do Radar (testáveis, sem rede). */
import type { ShopeeOffer } from "@/lib/marketplaces/shopee.server";

export const PAGE_SIZE = 50;
export const MAX_REQUESTS_PER_RUN = 20;
export const REQUEST_GAP_MS = 400;
export const VALID_HOURS = 24;
export const STALE_RUN_MIN = 15;

/** Quantas páginas buscar por ordenação, respeitando o limite de itens e de requisições. */
export function pagePlan(maxItems: number, sorts: number) {
  const perSort = Math.ceil(Math.max(10, maxItems) / sorts / PAGE_SIZE);
  return Math.max(1, Math.min(perSort, Math.floor(MAX_REQUESTS_PER_RUN / sorts)));
}

const numeric = (v: string | number | null | undefined, max: number) => {
  if (v == null || (typeof v === "string" && !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= max ? n : null;
};
const pct = (v: string | null | undefined) => {
  const n = numeric(v, 1);
  return n == null ? null : Math.round(n * 10000) / 100;
};
const cents = (v: string | null | undefined) => {
  const n = numeric(v, 21474836.47);
  return n == null || n <= 0 ? null : Math.round(n * 100) || null;
};

/** Converte uma oferta da Shopee em linha do Radar, só com campos que a API devolveu. */
export function shopeeToRow(n: ShopeeOffer, now: Date) {
  const price = cents(n.priceMin ?? n.price);
  const discount = numeric(n.priceDiscountRate, 100);
  const disc = discount != null && discount > 0 && discount < 100 ? discount : null;
  const previous = price != null && disc ? Math.round(price / (1 - disc / 100)) : null;
  const sales = numeric(n.sales, 2147483647);
  const base = pct(n.shopeeCommissionRate) ?? pct(n.commissionRate);
  const extra = pct(n.sellerCommissionRate);
  const end = n.periodEndTime ? new Date(n.periodEndTime * 1000) : null;
  const ttl = new Date(now.getTime() + VALID_HOURS * 3600_000);
  return {
    marketplace_slug: "shopee",
    external_id: `${n.shopId}:${n.itemId}`,
    name: n.productName.slice(0, 200),
    image_url: n.imageUrl,
    affiliate_url: n.offerLink,
    price_cents: price,
    original_price_cents: previous != null && previous <= 2147483647 ? previous : null,
    discount_pct: disc,
    commission_rate: base,
    extra_commission_rate: extra && extra > 0 ? extra : null,
    sales: sales != null && Number.isInteger(sales) ? sales : null,
    rating: numeric(n.ratingStar, 5),
    source: "shopee_api",
    fetched_at: now.toISOString(),
    valid_until: (end && end < ttl ? end : ttl).toISOString(),
  };
}

export type RunStatus = "ok" | "partial" | "failed" | "skipped";
export function runStatus(items: number, errors: number, sourcesTried: number): RunStatus {
  if (sourcesTried === 0) return "skipped";
  if (errors === 0) return "ok";
  return items > 0 ? "partial" : "failed";
}
