import { expect, test } from "vitest";
import { buildPriceChartModel } from "../../src/components/product-chart/chartData";
import { visibleSellerStats } from "../../src/components/product-chart/sellerStats";
import { buildSeriesFromCatalogIndexRow } from "../../src/utils/catalogTransforms";
import { getSeriesDiscountPercent } from "../../src/utils/priceStats";

const product = buildSeriesFromCatalogIndexRow({
  product_code: "main", product_name_normalized: "game", currency_code: "CZK",
  availability_label: "Skladem", stock_status_label: null, latest_price: 150,
  discount: { type: "previous", reference: 200, percent: 25, changedAt: "2026-01-02", expiresAt: "2099-01-01" },
  previous_price: 200, first_price: 300, list_price_with_vat: 150,
  source_url: null, latest_scraped_at: null, hero_image_url: null, short_description: null,
  offer_seller: "shop", metadata: { seller: "tlamagames" },
  price_points: [
    { rawDate: "2026-01-03", price: 10 },
    { rawDate: "2026-06-05", price: 100 },
    { rawDate: "2026-06-06", price: 150 },
  ],
});

test("card seller and discount belong to the offer, independently of presentation metadata", () => {
  expect(product.sellers[0].seller).toBe("shop");
  expect(getSeriesDiscountPercent(product)).toBe(25);
  expect(getSeriesDiscountPercent({ ...product, discount: null, listPrice: 30149 })).toBeNull();
  expect(getSeriesDiscountPercent({ ...product, discount: { ...product.discount!, expiresAt: "2000-01-01" } })).toBeNull();
  expect(getSeriesDiscountPercent({ ...product, previousPrice: null })).toBeNull();
});

test("chart and summaries use the same visible seller-day prices", () => {
  const second = { ...product.sellers[0], seller: "second", latestPrice: null,
    points: [{ rawDate: "2026-06-06", price: 0 }] };
  const empty = { ...second, seller: "empty", latestPrice: 1, points: [] };
  const series = { ...product, sellers: [...product.sellers, second, empty] };
  const model = buildPriceChartModel(series, "cs", "1M", new Set(["shop", "second", "empty"]));
  expect(visibleSellerStats(model)).toMatchObject([
    { minimum: 100, maximum: 150, average: 125, difference: 50, count: 2 },
    { minimum: 0, maximum: 0, average: 0, difference: null, count: 1 },
    { minimum: null, maximum: null, average: null, difference: null, count: 0 },
  ]);
  const full = buildPriceChartModel(series, "en", "MAX", new Set(["shop"]));
  expect(visibleSellerStats(full)).toMatchObject([{ minimum: 10, difference: 140, count: 3 }]);
});

test("each shop has one toggle, separate currency histories and comparable statistics", () => {
  const shop = { ...product.sellers[0], points: [
    { rawDate: "2026-01-03", price: 24.78, currency: "EUR" },
    { rawDate: "2026-06-05", price: 100, currency: "CZK" },
    { rawDate: "2026-06-06", price: 150, currency: "CZK" },
  ] };
  const series = { ...product, sellers: [shop] };
  const model = buildPriceChartModel(series, "cs", "MAX", new Set(["shop"]));
  expect(model.legendItems).toHaveLength(1);
  expect(model.axes.map((axis) => axis.currency)).toEqual(["CZK", "EUR"]);
  expect(model.axes[1].domain[1]).toBeLessThan(model.axes[0].domain[0]);
  expect(visibleSellerStats(model)).toMatchObject([
    { currency: "CZK", minimum: 100, average: 125, difference: 50 },
    { currency: "EUR", minimum: 24.78, latestPrice: null, difference: null },
  ]);
  const recent = buildPriceChartModel(series, "cs", "1M", new Set(["shop"]));
  expect(recent.axes).toHaveLength(1);
  expect(visibleSellerStats(recent)).toHaveLength(1);
});
