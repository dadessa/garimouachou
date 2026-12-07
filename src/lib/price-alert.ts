import { effectivePriceHours, validPriceCents } from "./price";
import { isObservationCurrent, supportsPriceHistory } from "./price-history";
import type { PriceObservation } from "./price-monitor";

export const ALERT_PILOT_LIMIT = 10;

export type AlertRequest = {
  marketplace: string;
  externalId: string;
  targetCents: number;
  consentedAt: string;
  cancelledAt: string | null;
  notifiedAt: string | null;
};

/** Pure eligibility check; the sender must atomically claim and recheck consent. */
export function eligibleAlert(
  request: AlertRequest,
  observation: PriceObservation,
  maxAgeHours: number,
  now = new Date(),
): boolean {
  const consent = Date.parse(request.consentedAt);
  if (!Number.isFinite(consent) || consent > now.getTime()) return false;
  if (request.cancelledAt !== null || request.notifiedAt !== null) return false;
  if (!validPriceCents(request.targetCents)) return false;
  if (!request.externalId || request.externalId !== observation.external_id) return false;
  if (request.marketplace !== observation.marketplace_slug) return false;
  if (!supportsPriceHistory(request.marketplace, observation.source)) return false;
  if (!Number.isFinite(maxAgeHours) || maxAgeHours <= 0) return false;
  if (Date.parse(observation.fetched_at) < consent) return false;
  return (
    isObservationCurrent(observation, effectivePriceHours(maxAgeHours, "api"), now) &&
    validPriceCents(observation.price_cents) &&
    observation.price_cents <= request.targetCents
  );
}
