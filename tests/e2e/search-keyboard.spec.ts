import { expect, test } from "playwright/test";
import { productDetailResponseFromRows } from "./apiMocks";
import type { Page, Route } from "playwright/test";

const alphaRow = {
  product_code: "P-ALPHA",
  product_name: "Alpha Game",
  product_name_normalized: "alpha-game",
  product_name_search: "alpha game",
  currency_code: "CZK",
  availability_label: "Nedostupné",
  stock_status_label: "Nedostupné",
  latest_price: 499,
  previous_price: 599,
  first_price: 699,
  list_price_with_vat: 799,
  source_url: "https://example.com/alpha",
  latest_scraped_at: "2026-01-01",
  hero_image_url: null,
  gallery_image_urls: [],
  seller_count: 1,
  short_description: null,
  supplementary_parameters: [],
  metadata: {},
  price_points: [],
  category_tags: ["Strategická"],
};

const betaRow = {
  ...alphaRow,
  product_code: "P-BETA",
  product_name: "Beta Game",
  product_name_normalized: "beta-game",
  product_name_search: "beta game",
  availability_label: "Skladem",
  stock_status_label: "Skladem",
  seller_count: 4,
  latest_price: 649,
};

const gammaRow = {
  ...alphaRow,
  product_code: "P-GAMMA",
  product_name: "Gamma Game",
  product_name_normalized: "gamma-game",
  product_name_search: "gamma game",
  availability_label: "Skladem",
  stock_status_label: "Skladem",
  seller_count: 1,
  latest_price: 599,
};

const buildExtraRow = (index: number) => ({
  ...alphaRow,
  product_code: `P-EXTRA-${index}`,
  product_name: `Extra Game ${index}`,
  product_name_normalized: `extra-game-${index}`,
  product_name_search: `extra game ${index}`,
  seller_count: 1,
  latest_price: 700 + index,
});

const searchRows = [
  betaRow,
  gammaRow,
  alphaRow,
  ...Array.from({ length: 10 }, (_, index) => buildExtraRow(index + 3)),
];

const fulfillJson = async (route: Route, body: unknown) =>
  route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify(body),
  });

const mockKeyboardSearchApi = async (
  page: Page,
  beforeProductResponse?: (slug: string) => Promise<void>
) => {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/catalog") {
      await fulfillJson(route, {
        rows: [alphaRow, betaRow],
        total: 2,
        total_estimate: 2,
        limit: 10,
        offset: 0,
      });
      return;
    }
    if (url.pathname === "/api/v1/meta/filter-options") {
      await fulfillJson(route, {
        categories: [],
        player_ranges: [],
        playtime_ranges: [],
        age_ratings: [],
        availability: [],
        price_movement: [],
      });
      return;
    }
    if (url.pathname === "/api/v1/meta/price-range") {
      await fulfillJson(route, { min_price: 149, max_price: 1999 });
      return;
    }
    if (url.pathname === "/api/v1/search/suggest") {
      await fulfillJson(route, { rows: searchRows });
      return;
    }
    if (url.pathname.startsWith("/api/v1/products/")) {
      const slug = url.pathname.split("/").at(-1);
      if (!slug) {
        await fulfillJson(route, { rows: [] });
        return;
      }
      await beforeProductResponse?.(slug);
      await fulfillJson(
        route,
        productDetailResponseFromRows(
          searchRows.filter((row) => row.product_name_normalized === slug)
        )
      );
      return;
    }
    await fulfillJson(route, { rows: [] });
  });
};

for (const activation of ["click", "keyboard"] as const) {
  test(`clearing search by ${activation} is ready for immediate typing`, async ({ page }) => {
    if (activation === "click") await page.setViewportSize({ width: 390, height: 844 });
    await mockKeyboardSearchApi(page);
    await page.goto("/deskove-hry?q=alpha&categories=strategicka");
    const input = page.getByRole("textbox");
    await input.focus();
    await expect(page.getByRole("button", { name: /Beta Game/ })).toBeVisible();
    const clear = page.getByRole("button", { name: "Vymazat vyhledávání" });
    if (activation === "click") await clear.click();
    else {
      await page.keyboard.press("Tab");
      await expect(clear).toBeFocused();
      await page.keyboard.press("Enter");
    }
    await expect(input).toBeFocused();
    await expect(input).toHaveValue("");
    await expect(page.locator("[data-search-result-row]")).toHaveCount(0);
    await page.keyboard.type("beta");
    await expect(input).toHaveValue("beta");
    await expect(page).toHaveURL(/\?q=alpha&categories=strategicka$/);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\?q=beta$/);
  });
}

test("editing removes stale suggestions before the next request", async ({ page }) => {
  await mockKeyboardSearchApi(page);
  const queries: string[] = [];
  await page.route("**/api/v1/search/suggest**", route => {
    const query = new URL(route.request().url()).searchParams.get("q") ?? "";
    queries.push(query);
    return fulfillJson(route, { rows: [query === "alpha" ? alphaRow : betaRow] });
  });
  await page.goto("/deskove-hry?q=alpha");
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toBeVisible();
  expect(queries).toEqual([]);
  const input = page.getByRole("textbox");
  await input.focus();
  const suggestion = page.locator("[data-search-result-row]");
  await expect(suggestion).toContainText("Alpha Game");
  await input.fill("beta");
  expect(await suggestion.count()).toBe(0);
  await expect(suggestion).toContainText("Beta Game");
  await input.fill("b");
  expect(await suggestion.count()).toBe(0);
  await expect(page.getByText("procházet návrhy")).toHaveCount(0);
  await input.fill("alpha");
  await expect(suggestion).toContainText("Alpha Game");
  expect(queries).toEqual(["alpha", "beta"]);
});

test("the API's exact match stays ahead of in-stock suggestions", async ({ page }) => {
  await mockKeyboardSearchApi(page);
  await page.route("**/api/v1/search/suggest**", (route) =>
    fulfillJson(route, { rows: [alphaRow, { ...betaRow, product_name: "Alpha Game XL" }] }));
  await page.goto("/deskove-hry");
  await page.getByRole("banner").getByRole("textbox").fill("Alpha Game");
  await expect(page.locator('[data-active-result="true"]')).toContainText("Alpha Game");
  await expect(page.locator('[data-active-result="true"]')).not.toContainText("XL");
});

test("slash focuses search and Enter opens all results after arrow navigation", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 1000 });
  await mockKeyboardSearchApi(page);
  await page.goto("/deskove-hry");

  const searchInput = page.getByRole("banner").getByRole("textbox");
  await page.locator("main").click({ position: { x: 20, y: 20 } });
  await page.keyboard.press("/");
  await expect(searchInput).toBeFocused();
  await expect(searchInput).toHaveValue("");

  await searchInput.fill("game");
  await expect(page.getByRole("button", { name: /Alpha Game/ })).toBeVisible();
  await expect(page.getByText("zaměřit hledání")).toHaveCount(0);
  await expect(page.getByText("procházet návrhy")).toBeVisible();
  await expect(page.getByText("zobrazit všechny výsledky")).toBeVisible();
  await expect(page.getByText("zavřít")).toBeVisible();
  await expect(page.locator('[data-search-result-row="true"]')).not.toHaveCount(0);
  const tallViewportResultCount = await page.locator('[data-search-result-row="true"]').count();
  expect(tallViewportResultCount).toBeLessThan(searchRows.length);
  await expect(page.locator('[data-active-result="true"]')).toContainText("Beta Game");
  await expect(page.locator('[data-search-result-row="true"]').first()).toContainText("Beta Game");
  await expect(page.locator('[data-search-result-row="true"]').nth(1)).toContainText("Gamma Game");

  await page.setViewportSize({ width: 1280, height: 560 });
  await expect
    .poll(() => page.locator('[data-search-result-row="true"]').count())
    .toBeLessThan(tallViewportResultCount);
  await page.setViewportSize({ width: 1280, height: 1000 });
  await expect
    .poll(() => page.locator('[data-search-result-row="true"]').count())
    .toBe(tallViewportResultCount);
  await expect(page.locator('[data-active-result="true"]')).toContainText("Beta Game");

  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-active-result="true"]')).toContainText("Gamma Game");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-active-result="true"]')).toContainText("Alpha Game");
  await page.keyboard.press("ArrowDown");
  await expect(page.locator('[data-active-result="true"]')).toContainText("Extra Game 3");
  await page.keyboard.press("ArrowUp");
  await expect(page.locator('[data-active-result="true"]')).toContainText("Alpha Game");

  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/deskove-hry\?q=game$/);
  await expect(page.locator('[data-search-result-row="true"]')).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Výsledky vyhledávání pro „game“" })).toBeVisible();
});

test("escape closes suggestions and slash is ignored inside search input", async ({ page }) => {
  await mockKeyboardSearchApi(page);
  await page.goto("/deskove-hry");

  const searchInput = page.getByRole("banner").getByRole("textbox");
  await searchInput.fill("ga");
  await page.keyboard.press("/");
  await expect(searchInput).toHaveValue("ga/");

  await searchInput.fill("game");
  await expect(page.getByRole("button", { name: /Alpha Game/ })).toBeVisible();
  await page.keyboard.press("Escape");

  await expect(page.getByRole("button", { name: /Alpha Game/ })).toHaveCount(0);
  await expect(searchInput).toHaveValue("game");
});

test("selecting a suggestion on product detail keeps the new product route", async ({ page }) => {
  let releaseBetaResponse: () => void = () => undefined;
  const betaResponsePending = new Promise<void>((resolve) => {
    releaseBetaResponse = resolve;
  });
  await mockKeyboardSearchApi(page, async (slug) => {
    if (slug === "beta-game") await betaResponsePending;
  });
  await page.goto("/deskove-hry/alpha-game");
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toBeVisible();

  const searchInput = page.getByRole("banner").getByRole("textbox");
  await searchInput.fill("beta");
  await page.getByRole("button", { name: /Beta Game/ }).click();

  await expect(page).toHaveURL(/\/deskove-hry\/beta-game$/);
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toHaveCount(0);
  releaseBetaResponse();
  await expect(page.getByRole("heading", { name: "Beta Game" })).toBeVisible();
});
