import { describe, expect, test } from "vitest";
import type { ProductRow } from "../../src/types/product";
import { buildProductSeries } from "../../src/utils/productSeries/buildProductSeries";

const productRow = (overrides: Partial<ProductRow>): ProductRow => ({
  id: 1,
  product_code: "CODE-1",
  product_name_original: "Alpha Game",
  product_name_normalized: "canonical-alpha",
  price_with_vat: 599,
  list_price_with_vat: 899,
  currency_code: "CZK",
  source_url: "https://shop.test/alpha",
  availability_label: "Skladem",
  stock_status_label: null,
  hero_image_url: null,
  gallery_image_urls: [],
  short_description: null,
  scraped_at: "2026-07-17T12:00:00Z",
  price_date: "2026-07-17",
  seller: "other-shop",
  latest_price: 599,
  previous_price: 699,
  first_price: 799,
  latest_scraped_at: "2026-07-17T12:00:00Z",
  ...overrides,
});

describe("product series regressions", () => {
  test("only omitted offer fields fall back to the seller's sorted history", () => {
    const legacy = { first_price: undefined, previous_price: undefined, latest_price: undefined };
    const [series] = buildProductSeries([
      productRow({ ...legacy, price_date: "2026-07-18", price_with_vat: 80 }),
      productRow({ ...legacy, price_date: "2026-07-17", price_with_vat: 100 }),
      productRow({ ...legacy, seller: "closed", latest_price: null, price_with_vat: 25 }),
      productRow({ ...legacy, seller: "closed", latest_price: 10, price_with_vat: 10 }),
    ]);

    expect(series.sellers.find(shop => shop.seller === "other-shop"))
      .toMatchObject({ firstPrice: 100, previousPrice: 100, latestPrice: 80 });
    expect(series.sellers.find(shop => shop.seller === "closed"))
      .toMatchObject({ firstPrice: 25, previousPrice: null, latestPrice: null });
  });

  test("seller fields keep independent fallbacks across out-of-order observations", () => {
    const [series] = buildProductSeries([
      productRow({ seller: " SHOP ", availability_label: "old", gallery_image_urls: ["/a.jpg"],
        supplementary_parameters: { "Herní kategorie": "Rodinné" } }),
      productRow({ seller: "shop", scraped_at: "2026-07-20", availability_label: null,
        gallery_image_urls: ["/b.jpg", "/a.jpg"], supplementary_parameters: { age: 8 } }),
      productRow({ seller: "shop", scraped_at: "2026-07-18", availability_label: "stale",
        hero_image_url: "/c.jpg", supplementary_parameters: { age: 7 } }),
    ]);
    expect(series).toMatchObject({
      sellerCount: 1, primarySeller: "shop", availabilityLabel: null, heroImage: "/c.jpg",
      galleryImages: ["/a.jpg", "/b.jpg"], categoryTags: ["Rodinné"],
      supplementaryParameters: [{ name: "age", value: "8" }],
    });
  });

  test("shared seller details are read once while every price day is retained", () => {
    let reads = 0;
    const parameters = {
      get age() {
        reads += 1;
        return 8;
      },
    };
    const [series] = buildProductSeries(["01", "02", "03"].map(day => productRow({
      price_date: `2026-07-${day}`, scraped_at: `2026-07-${day}`,
      supplementary_parameters: parameters,
    })));

    expect(series.points).toHaveLength(3);
    expect(series.supplementaryParameters).toEqual([{ name: "age", value: "8" }]);
    expect(reads).toBe(1);
  });

  test("a change to either shared field still uses the latest observation", () => {
    const shared = { age: 8 };
    const [series] = buildProductSeries([
      productRow({ seller: "a", supplementary_parameters: shared }),
      productRow({ seller: "a", supplementary_parameters: shared,
        scraped_at: "2026-07-18", availability_label: null }),
      productRow({ seller: "b", supplementary_parameters: shared }),
      productRow({ seller: "b", supplementary_parameters: { age: 10 }, scraped_at: "2026-07-18" }),
    ]);

    expect(series.sellers.find(shop => shop.seller === "a")?.availabilityLabel).toBeNull();
    expect(series.sellers.find(shop => shop.seller === "b")?.supplementaryParameters)
      .toEqual([{ name: "age", value: "10" }]);
  });

  test("keeps current offers and presentation when a seller has no chart points", () => {
    const [series] = buildProductSeries([
      productRow({
        seller: "tlamagames",
        price_with_vat: null,
        price_date: null,
        scraped_at: "",
        latest_scraped_at: null,
        latest_price: 0,
        hero_image_url: "https://img.test/tlama.jpg",
      }),
      productRow({ seller: "planetaher" }),
    ]);

    expect(series?.primarySeller).toBe("tlamagames");
    expect(series?.heroImage).toBe("https://img.test/tlama.jpg");
    expect(series?.sellerCount).toBe(2);
    expect(series?.sellers[0]?.latestPrice).toBe(0);
    expect(series?.sellers[0]?.points).toEqual([]);
    expect(series?.sellers[1]?.points).toHaveLength(1);
  });

  test("keeps a known product without prices instead of treating it as missing", () => {
    const [series] = buildProductSeries([
      productRow({ price_with_vat: null, latest_price: null }),
    ]);

    expect(series?.slug).toBe("canonical-alpha");
    expect(series?.latestPrice).toBeNull();
    expect(series?.sellers).toHaveLength(1);
    expect(series?.points).toEqual([]);
  });

  test("preserves seller series and applies TLAMA presentation priority", () => {
    const rows = [
      productRow({
        id: 1,
        seller: "planetaher",
        product_code: "PLANETA-1",
        price_with_vat: 579,
        latest_price: 579,
        hero_image_url: "https://img.test/fallback.jpg",
        short_description: "Fallback description",
      }),
      productRow({
        id: 2,
        seller: "tlamagames",
        product_code: "TLAMA-1",
        price_with_vat: 599,
        latest_price: null,
        hero_image_url: null,
        short_description: null,
      }),
    ];

    const [series] = buildProductSeries(rows);

    expect(series?.slug).toBe("canonical-alpha");
    expect(series?.primarySeller).toBe("tlamagames");
    expect(series?.sellers.map((seller) => seller.seller)).toEqual([
      "tlamagames",
      "planetaher",
    ]);
    expect(series?.sellers).toHaveLength(2);
    expect(series?.latestPrice).toBeNull();
    expect(series?.heroImage).toBe("https://img.test/fallback.jpg");
    expect(series?.shortDescription).toBe("Fallback description");
    expect(series?.sellers[0]?.points).toEqual([
      { rawDate: "2026-07-17", price: 599, currency: "CZK" },
    ]);
    expect(series?.sellers[1]?.points).toEqual([
      { rawDate: "2026-07-17", price: 579, currency: "CZK" },
    ]);
  });

  test("deduplicates dates only within each seller", () => {
    const rows = [
      productRow({ id: 1, seller: "tlamagames", price_with_vat: 700 }),
      productRow({ id: 2, seller: "tlamagames", price_with_vat: 650 }),
      productRow({ id: 3, seller: "planetaher", price_with_vat: 600 }),
    ];

    const [series] = buildProductSeries(rows);

    expect(series?.sellers[0]?.points).toHaveLength(1);
    expect(series?.sellers[1]?.points).toHaveLength(1);
    expect(series?.sellerCount).toBe(2);
  });
});
