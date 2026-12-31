import { expect, test } from "playwright/test";
import { baseCatalogRow as catalogRow, mockSearchPageApi } from "./apiMocks";

test("partial filter metadata preserves fallback groups and clears obsolete price bounds", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.route("**/api/v1/meta/filter-options**", route => route.fulfill({
    json: { player_ranges: [{ value: "2-4", label: "Two to four" }], age_ratings: [] },
  }));
  await page.route("**/api/v1/meta/price-range**", route => {
    const filtered = new URL(route.request().url()).searchParams.has("players");
    return route.fulfill({ json: { min_price: 10.9, max_price: filtered ? null : 150.1 } });
  });

  await page.goto("/deskove-hry");
  const slider = page.getByRole("slider");
  await expect(slider.first()).toHaveAttribute("min", "10");
  await expect(slider.last()).toHaveAttribute("max", "151");
  await expect(page.getByRole("checkbox", { name: "Two to four" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "6+" })).toBeVisible();
  await expect(page.getByRole("checkbox", { name: "Skladem" })).toBeVisible();
  const nextRange = page.waitForResponse(response => response.url().includes("price-range?players=2-4"));
  await page.getByRole("checkbox", { name: "Two to four" }).check();
  await nextRange;
  await expect(slider).toHaveCount(0);
  await expect(page.getByRole("spinbutton")).toHaveCount(2);
});

test("filter metadata comes from API and reset clears active filters", async ({ page }) => {
  const filterOptionUrls: string[] = [];
  const priceRangeUrls: string[] = [];
  await page.route("**/api/v1/meta/filter-options**", async (route) => {
    filterOptionUrls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: [
          { value: "strategicka", label: "Strategy" },
          { value: "rodinna", label: "Family" },
        ],
        player_ranges: [
          { value: "1-2", label: "1-2" },
          { value: "2-4", label: "2-4" },
          { value: "4-plus", label: "4+" },
        ],
        playtime_ranges: [{ value: "30-60", label: "30-60 min" }],
        age_ratings: [{ value: "8", label: "8+" }],
        availability: [{ value: "available", label: "Skladem" }],
        price_movement: [{ value: "decreased", label: "Sale" }],
      }),
    });
  });
  await page.route("**/api/v1/meta/price-range**", async (route) => {
    priceRangeUrls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: '{"min_price":149,"max_price":1999}',
    });
  });
  await page.route("**/api/v1/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        rows: [catalogRow],
        total: 1,
        total_estimate: 1,
        limit: 10,
        offset: 0,
      }),
    });
  });
  await page.route("**/api/v1/search/suggest**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"rows":[]}' });
  });

  await page.goto("/deskove-hry");
  await expect(page.getByRole("banner").getByRole("link", { name: "Katalog" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "E-shopy" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Rodinn/ }).first()).toBeVisible();
  await expect(page.getByRole("button", { name: /Strategick/ }).first()).toBeVisible();
  await expect.poll(() => filterOptionUrls.length).toBeGreaterThan(0);
  await expect(page.locator('input[type="range"]').first()).toHaveAttribute("max", "1999");
  await expect(page.getByText("Nejvýhodnější ceny")).toHaveCount(0);
  await expect(page.getByText("3 e-shopy", { exact: true })).toBeVisible();
  await expect(page.locator("main svg.lucide-star")).toHaveCount(0);
  await page
    .getByRole("button", { name: /Strategick/ })
    .first()
    .click();
  await expect(page.getByRole("button", { name: "Odebrat filtr Strategická" })).toBeVisible();
  await expect.poll(() => priceRangeUrls.some((url) => url.includes("categories=strategicka"))).toBe(true);
  await page.getByLabel("Skladem").click();
  await expect(page.getByText("Skladem").last()).toBeVisible();
  await expect.poll(() => priceRangeUrls.some((url) => url.includes("availability=available"))).toBe(true);
  const saleFilter = page.getByLabel(/slev/i);
  await saleFilter.click();
  await expect(page.getByText("Ve slevě").last()).toBeVisible();
  await expect.poll(() => priceRangeUrls.some((url) => url.includes("price_movement=decreased"))).toBe(true);
  await page.getByRole("button", { name: /Vymazat/ }).click();
  await expect(page.getByRole("button", { name: /Vymazat/ })).toHaveCount(0);
  await expect(page.getByLabel("Skladem")).not.toBeChecked();
  await expect(saleFilter).not.toBeChecked();
});

test("catalog and search overlay show skeletons while API responses are pending", async ({ page }) => {
  let releaseCatalogResponse: () => void = () => undefined;
  let releaseSearchResponse: () => void = () => undefined;
  const catalogPending = new Promise<void>((resolve) => {
    releaseCatalogResponse = resolve;
  });
  const searchPending = new Promise<void>((resolve) => {
    releaseSearchResponse = resolve;
  });
  await page.route("**/api/v1/**", async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/v1/catalog") {
      await catalogPending;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          rows: [catalogRow],
          total: 1,
          total_estimate: 1,
          limit: 10,
          offset: 0,
        }),
      });
      return;
    }
    if (path === "/api/v1/search/suggest") {
      await searchPending;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ rows: [catalogRow] }),
      });
      return;
    }
    if (path === "/api/v1/meta/price-range") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: '{"min_price":149,"max_price":1999}',
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: [],
        player_ranges: [],
        playtime_ranges: [],
        age_ratings: [],
        availability: [],
        price_movement: [],
      }),
    });
  });

  await page.goto("/deskove-hry");
  await expect(page.getByRole("status", { name: "Nacitani produktu" })).toBeVisible();
  releaseCatalogResponse();
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toBeVisible();
  await page.getByRole("banner").getByRole("textbox").fill("alpha");
  await expect(page.getByRole("status", { name: "Nacitani vysledku vyhledavani" })).toBeVisible();
  releaseSearchResponse();
  await expect(page.getByRole("button", { name: /Alpha Game/ })).toBeVisible();
});

test("manual price filters normalize negative and reversed bounds", async ({ page }) => {
  const catalogUrls: string[] = [];
  await mockSearchPageApi(page);
  await page.route("**/api/v1/catalog**", async (route) => {
    catalogUrls.push(route.request().url());
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ rows: [catalogRow], total: 1, total_estimate: 1 }),
    });
  });

  await page.goto("/deskove-hry");
  const priceInputs = page.locator('input[type="number"]');
  await priceInputs.nth(0).fill("-25");
  await priceInputs.nth(0).blur();
  await expect(priceInputs.nth(0)).toHaveValue("0");

  await priceInputs.nth(0).fill("1200");
  await priceInputs.nth(1).fill("500");
  await priceInputs.nth(1).blur();
  await expect(priceInputs.nth(0)).toHaveValue("500");
  await expect(priceInputs.nth(1)).toHaveValue("1200");
  await expect
    .poll(() =>
      catalogUrls.some((requestUrl) => {
        const url = new URL(requestUrl);
        return url.searchParams.get("min_price") === "500" && url.searchParams.get("max_price") === "1200";
      }),
    )
    .toBe(true);

  const invalidRequest = catalogUrls.some((requestUrl) => {
    const url = new URL(requestUrl);
    const min = Number(url.searchParams.get("min_price"));
    const max = url.searchParams.has("max_price") ? Number(url.searchParams.get("max_price")) : Infinity;
    return min < 0 || max < 0 || min > max;
  });
  expect(invalidRequest).toBe(false);
});
