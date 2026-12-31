import { expect, it } from "vitest";
import type { ProductSeries, SellerSeries } from "../../src/types/product";
import { currentOffers, isSellerAvailable } from "../../src/utils/productOffers";
import { productFacts, prioritizeParameters } from "../../src/utils/productFacts";

const seller = (name: string, price: number | null, availability: string): SellerSeries => ({
  seller: name,
  label: name,
  productCode: name,
  latestPrice: price,
  availabilityLabel: availability,
  listPrice: null,
  previousPrice: null,
  firstPrice: null,
  latestScrapedAt: null,
  points: [],
  supplementaryParameters: [],
  categoryTags: [],
});
const product = (sellers: SellerSeries[]) => ({ sellers }) as ProductSeries;

it("prefers confirmed stock over cheaper unavailable and unknown offers", () => {
  const series = product([
    seller("sold-out", 1, "Vyprodáno"),
    seller("stock", 100, "Skladem"),
    seller("unknown", 2, ""),
    seller("history", null, "Skladem"),
  ]);
  expect(currentOffers(series).map((entry) => entry.seller)).toEqual(["stock", "sold-out", "unknown"]);
  expect(currentOffers(series).find(isSellerAvailable)?.seller).toBe("stock");
});
it("preserves free offers and does not invent stock when none is confirmed", () => {
  const offers = currentOffers(product([seller("free", 0, "https://schema.org/InStock")]));
  expect(offers.find(isSellerAvailable)?.latestPrice).toBe(0);
  expect(isSellerAvailable(seller("preorder", 100, "Předobjednávka"))).toBe(false);
});
it("prioritizes gameplay facts and keeps secondary parameters accessible", () => {
  const parameters = [
    { name: "EAN", value: "123" },
    { name: "Minimální počet hráčů", value: "2" },
    { name: "Maximální počet hráčů", value: "4" },
    { name: "Jazyk hry", value: "český" },
  ];
  expect(productFacts(parameters, (key) => key)).toEqual([
    { name: "detailPlayers", value: "2–4" },
    { name: "detailLanguage", value: "český" },
  ]);
  expect(prioritizeParameters(parameters).at(-1)?.name).toBe("EAN");
  expect(prioritizeParameters(parameters)).toHaveLength(4);
});

it("does not highlight natural-language out-of-stock labels", () => {
  for (const label of ["Out of stock", "Není skladem", "Not in stock", "Pre-order"]) {
    expect(isSellerAvailable(seller("shop", 10, label))).toBe(false);
  }
});

it("ranks stock first and compares prices within the preferred currency", () => {
  const czk = { ...seller("cz", 539, "Skladem"), currency: "CZK" };
  const eur = { ...seller("eu", 24.78, "In stock"), currency: "EUR" };
  const empty = { ...seller("empty", 1, "skladem 0 ks"), currency: "CZK" };
  expect(currentOffers(product([eur, empty, czk]))).toEqual([czk, eur, empty]);
  expect(currentOffers(product([empty, eur])).find(isSellerAvailable)).toEqual(eur);
});
