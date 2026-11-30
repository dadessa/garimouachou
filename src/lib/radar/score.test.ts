import { describe, expect, it } from "vitest";
import {
  DEFAULT_WEIGHTS,
  commissionCents,
  totalRate,
  revenueScenarios,
  scoreAll,
  seasonality,
  type RadarInput,
} from "./score";

const base: RadarInput = {
  id: "a",
  marketplace: "shopee",
  category: "casa",
  priceCents: 10000,
  commissionRate: 10,
  sales: 100,
  searchVolume: null,
  growthPct: 10,
  rating: 5,
  seasonalDates: [],
  internalClicks: null,
};

describe("radar score", () => {
  it("pesos padrão do briefing somam 100", () => {
    expect(Object.values(DEFAULT_WEIGHTS).reduce((a, b) => a + b, 0)).toBe(100);
    expect(DEFAULT_WEIGHTS.demand).toBe(30);
    expect(DEFAULT_WEIGHTS.commission).toBe(25);
  });
  it("comissão por venda = preço × percentual", () => {
    expect(commissionCents(10000, 7.5)).toBe(750);
    expect(commissionCents(null, 7.5)).toBeNull();
  });
  it("indicador ausente baixa a confiança e é sinalizado", () => {
    const r = scoreAll(
      [{ ...base, rating: null, growthPct: null, commissionRate: null }],
      DEFAULT_WEIGHTS,
    ).get("a")!;
    expect(r.missing).toContain("rating");
    expect(r.missing).toContain("commission");
    expect(r.confidence).toBe("baixa");
  });
  it("mais vendas no mesmo grupo dá score maior", () => {
    const m = scoreAll([base, { ...base, id: "b", sales: 10 }], DEFAULT_WEIGHTS);
    expect(m.get("a")!.score).toBeGreaterThan(m.get("b")!.score);
  });
  it("procura não é contada como venda", () => {
    const r = scoreAll([{ ...base, sales: null, searchVolume: 500 }], DEFAULT_WEIGHTS).get("a")!;
    expect(r.demandFromSearch).toBe(true);
  });
  it("sazonalidade só vale até 45 dias antes da data", () => {
    const d = new Date("2026-11-20T00:00:00Z");
    expect(seasonality(["11-27"], d)).toBeGreaterThan(0.8);
    expect(seasonality(["05-10"], d)).toBe(0);
    expect(seasonality([], d)).toBeNull();
  });
  it("cenários por 100 cliques usam a comissão", () => {
    expect(revenueScenarios(1000, [0.02])).toEqual([{ conversion: 0.02, cents: 2000 }]);
  });
});

describe("integridade numérica do radar", () => {
  it("rejeita taxas inválidas sem confundir ausência com zero", () => {
    expect(totalRate(null, null)).toBeNull();
    expect(totalRate(0, 0)).toBe(0);
    expect(totalRate(10, 5)).toBe(15);
    for (const invalid of [NaN, Infinity, -1, 101]) {
      expect(totalRate(invalid, 5)).toBeNull();
      expect(commissionCents(10000, invalid)).toBeNull();
    }
    expect(totalRate(90, 20)).toBeNull();
    expect(commissionCents(-1, 10)).toBeNull();
    expect(commissionCents(Infinity, 10)).toBeNull();
  });
  it("isola observações não finitas sem prejudicar outros produtos", () => {
    const clean = scoreAll([base], DEFAULT_WEIGHTS).get("a");
    const scores = scoreAll(
      [base, { ...base, id: "b", sales: NaN, commissionRate: Infinity }],
      DEFAULT_WEIGHTS,
    );
    expect(scores.get("a")).toEqual(clean);
    expect(scores.get("b")!.missing).toContain("demand");
    expect(scores.get("b")!.missing).toContain("commission");
    expect(Number.isFinite(scores.get("b")!.score)).toBe(true);
  });
});

describe("pesos e projeções do radar", () => {
  it("ignora pesos inválidos e mantém score finito", () => {
    const weights = { ...DEFAULT_WEIGHTS, demand: NaN, commission: Infinity };
    const result = scoreAll([base], weights).get("a")!;
    expect(Number.isFinite(result.score)).toBe(true);
    expect(result.coverage).toBeGreaterThanOrEqual(0);
    expect(result.coverage).toBeLessThanOrEqual(1);
  });
  it("rejeita conversões inválidas sem eliminar cenários válidos", () => {
    expect(revenueScenarios(1000, [NaN, Infinity, -1, 2, 0, 0.02])).toEqual([
      { conversion: 0, cents: 0 },
      { conversion: 0.02, cents: 2000 },
    ]);
    expect(revenueScenarios(-1)).toBeNull();
    expect(revenueScenarios(Infinity)).toBeNull();
  });
});

describe("avaliações e descontos do radar", () => {
  it("ignora descontos inválidos sem perder a observação de preço", () => {
    const clean = scoreAll([base], DEFAULT_WEIGHTS).get("a");
    for (const discountPct of [NaN, Infinity, -1, 101]) {
      expect(scoreAll([{ ...base, discountPct }], DEFAULT_WEIGHTS).get("a")).toEqual(clean);
    }
  });
  it("trata avaliações fora da faixa como ausentes", () => {
    for (const rating of [NaN, Infinity, -1, 6]) {
      const result = scoreAll([{ ...base, rating }], DEFAULT_WEIGHTS).get("a")!;
      expect(result.missing).toContain("rating");
      expect(result.values.rating).toBeUndefined();
    }
  });
});
