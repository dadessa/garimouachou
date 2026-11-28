import { describe, expect, it } from "vitest";
import type { ShopeeOffer } from "@/lib/marketplaces/shopee.server";
import { shopeeToRow } from "./collect";

const now = new Date("2026-11-28T12:00:00Z");
const offer: ShopeeOffer = {
  itemId: 1,
  shopId: 2,
  productName: "Produto",
  imageUrl: null,
  price: "100",
  priceMin: "100",
  priceMax: "100",
  priceDiscountRate: 20,
  commissionRate: "0.05",
  sales: 10,
  offerLink: "https://shopee.com.br/offer",
  productLink: "https://shopee.com.br/product",
  ratingStar: "4.5",
};

describe("normalização Shopee", () => {
  it("preserva valores válidos", () => {
    expect(shopeeToRow(offer, now)).toMatchObject({
      price_cents: 10000,
      original_price_cents: 12500,
      discount_pct: 20,
      commission_rate: 5,
      rating: 4.5,
      sales: 10,
    });
  });

  it.each(["-1", "Infinity", "NaN", " ", "999999999"])("rejeita preço %s", (priceMin) => {
    expect(shopeeToRow({ ...offer, priceMin }, now).price_cents).toBeNull();
  });

  it.each([100, 101, -1, Infinity, NaN])("rejeita desconto %s", (priceDiscountRate) => {
    expect(shopeeToRow({ ...offer, priceDiscountRate }, now)).toMatchObject({
      discount_pct: null,
      original_price_cents: null,
    });
  });

  it("rejeita comissão, avaliação e vendas inconsistentes", () => {
    expect(
      shopeeToRow({ ...offer, commissionRate: "-1", ratingStar: "6", sales: 1.5 }, now),
    ).toMatchObject({ commission_rate: null, rating: null, sales: null });
  });
});
