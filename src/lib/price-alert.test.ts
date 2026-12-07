import { describe, expect, it } from "vitest";
import { eligibleAlert, type AlertRequest } from "./price-alert";
import type { PriceObservation } from "./price-monitor";

const now = new Date("2026-12-06T15:00:00Z");
const request: AlertRequest = {
  marketplace: "shopee",
  externalId: "12:34",
  targetCents: 10000,
  consentedAt: "2026-12-06T12:00:00Z",
  cancelledAt: null,
  notifiedAt: null,
};
const observation: PriceObservation = {
  marketplace_slug: "shopee",
  external_id: "12:34",
  price_cents: 10000,
  fetched_at: "2026-12-06T14:00:00Z",
  valid_until: "2026-12-06T20:00:00Z",
  source: "shopee_api",
};

describe("price alert pilot", () => {
  it("accepts a fresh exact match at or below the target", () => {
    expect(eligibleAlert(request, observation, 6, now)).toBe(true);
    expect(eligibleAlert(request, { ...observation, price_cents: 9999 }, 6, now)).toBe(true);
    expect(eligibleAlert(request, { ...observation, price_cents: 10001 }, 6, now)).toBe(false);
  });

  it("rejects cancellation, prior notification and invalid consent", () => {
    for (const patch of [
      { cancelledAt: now.toISOString() },
      { notifiedAt: now.toISOString() },
      { consentedAt: "invalid" },
      { consentedAt: "2026-12-06T16:00:00Z" },
    ]) {
      expect(eligibleAlert({ ...request, ...patch }, observation, 6, now)).toBe(false);
    }
  });

  it("rejects stale, expired, future and pre-consent observations", () => {
    for (const patch of [
      { fetched_at: "2026-12-06T08:00:00Z" },
      { valid_until: now.toISOString() },
      { fetched_at: "2026-12-06T16:00:00Z" },
      { fetched_at: "2026-12-06T11:59:00Z" },
    ]) {
      expect(eligibleAlert(request, { ...observation, ...patch }, 24, now)).toBe(false);
    }
  });

  it("rejects wrong product, marketplace, source and invalid price", () => {
    for (const patch of [
      { external_id: "12:35" },
      { marketplace_slug: "magalu" },
      { price_cents: 0 },
      { price_cents: null },
    ]) {
      expect(eligibleAlert(request, { ...observation, ...patch }, 6, now)).toBe(false);
    }
    expect(
      eligibleAlert(
        { ...request, marketplace: "amazon" },
        { ...observation, marketplace_slug: "amazon", source: "mcp_afiliado" },
        6,
        now,
      ),
    ).toBe(false);
    expect(eligibleAlert({ ...request, targetCents: NaN }, observation, 6, now)).toBe(false);
  });
});
