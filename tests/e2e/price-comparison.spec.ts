import { expect, test } from "playwright/test";
import { baseCatalogRow, mockSearchPageApi, productDetailResponseFromRows } from "./apiMocks";

test("each seller and currency marks its own last visible price", async ({ page }) => {
  const observation = (seller: string, scraped_at: string, price_with_vat: number, currency_code = "CZK") =>
    ({ ...baseCatalogRow, seller, scraped_at, price_with_vat, currency_code });
  const product = productDetailResponseFromRows([
    observation("tlamagames", "2026-05-01", 550),
    observation("tlamagames", "2026-05-07", 539),
    observation("tlamagames", "2026-05-10", 22, "EUR"),
    observation("imago", "2026-05-01", 0),
  ]);
  await page.route("**/api/v1/products/alpha-game*", route => route.fulfill({ json: product }));
  await page.goto("/deskove-hry/alpha-game");

  const markers = page.getByRole("application").locator("circle");
  await expect(markers).toHaveCount(3);
  const positions = await markers.evaluateAll(circles => circles.map(circle => circle.getAttribute("cx")));
  expect(new Set(positions).size).toBe(3);

  await page.getByRole("button", { name: "Skrýt Tlama Games" }).click();
  await expect(markers).toHaveCount(1);
  await expect(markers).toBeVisible();
});

test("currency axes and seller toggles work on mobile and desktop", async ({ page }) => {
  const offer = (seller: string, currency_code: string, price_with_vat: number) => ({
    ...baseCatalogRow, seller, currency_code, price_with_vat, scraped_at: "2026-05-01",
  });
  const product = productDetailResponseFromRows([
    offer("tlamagames", "CZK", 539), offer("najada", "EUR", 24.78), offer("imago", "USD", 20),
  ]);
  await page.route("**/api/v1/products/alpha-game*", (route) => route.fulfill({ json: product }));
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/deskove-hry/alpha-game");
  const charts = page.getByRole("application");
  await expect(charts).toHaveCount(3);
  await expect(charts.nth(1)).toContainText("€");
  await page.getByRole("button", { name: /Skrýt Imago/i }).click();
  await expect(charts).toHaveCount(1);
  await expect(charts).toContainText("Kč");
  await expect(charts).toContainText("€");
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect(page.getByRole("table", { name: "Cenové statistiky" })).toContainText(/24,78\s*€/);
  await page.getByRole("button", { name: "Skrýt Tlama Games" }).click();
  await expect(charts).not.toContainText("Kč");
  await expect(charts).toContainText("€");
});


test("period and shop selections control the visible price statistics", async ({ page }) => {
  const snapshot = (seller: string, scraped_at: string, price_with_vat: number) =>
    ({ ...baseCatalogRow, seller, scraped_at, price_with_vat });
  const product = productDetailResponseFromRows([
    snapshot("tlamagames", "2026-01-01", 100),
    snapshot("tlamagames", "2026-05-01", 300),
    snapshot("tlamagames", "2026-05-20", 500),
    snapshot("najada", "2026-05-20", 0),
  ]);
  await page.route("**/api/v1/products/alpha-game*", (route) => route.fulfill({ json: product }));
  await page.goto("/deskove-hry/alpha-game");
  const stats = page.getByRole("table", { name: "Cenové statistiky" });
  const shop = stats.getByRole("row").filter({ hasText: "Tlama Games" });
  await expect(shop).toContainText(/300.*400.*500.*\+200/);
  await expect(stats.getByText("Jediný záznam")).toBeVisible();
  await page.getByRole("button", { name: "MAX", exact: true }).click();
  await expect(shop).toContainText(/100.*300.*500.*\+400/);
  await page.getByRole("button", { name: "Skrýt Tlama Games" }).click();
  await expect(shop).toHaveCount(0);
  await expect(stats.getByText("Najáda")).toBeVisible();
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("table", { name: "Price statistics" })).toContainText("One record");
});

test("homepage collections link to matching in-stock catalog results", async ({ page }) => {
  await mockSearchPageApi(page);
  const requests: URLSearchParams[] = [];
  await page.route("**/api/v1/catalog?*", async (route) => {
    const params = new URL(route.request().url()).searchParams;
    requests.push(params);
    const rows = Array.from({ length: 5 }, (_, index) => ({
      discount: params.get("sort") === "discount" ? {
        reference: 599, percent: 17, type: "previous", changedAt: "2026-06-02", expiresAt: "2099-01-01",
      } : null,
      ...baseCatalogRow, product_name_normalized: `game-${params.get("sort")}-${index}`,
      product_name: `Game ${index}`, metadata: { minPlayers: 2, maxPlayers: 4, minPlaytime: 30, maxPlaytime: 45 },
    }));
    const json = params.get("count") === "none" ? { rows } : { rows, total: rows.length };
    await route.fulfill({ json });
  });
  await page.goto("/");
  await expect(page.getByRole("textbox")).toHaveCount(1);
  const cards = page.locator('main a[href^="/deskove-hry/game-"]');
  await expect(cards).toHaveCount(15);
  const discounts = page.getByRole("region", { name: "Nejvíce zlevněné hry" });
  await expect(discounts.getByTitle(/Zlevněno .* z 599/)).toHaveCount(5);
  await expect(cards.first()).not.toContainText("%");
  expect(requests.every(params => params.get("availability") === "available" && params.get("view") === "cards")).toBe(true);
  expect(requests.every(params => params.get("count") === "none")).toBe(true);
  await expect(cards.first()).toContainText(/od 499/);
  await expect(cards.first()).toContainText("2–4 hráči · 30–45 min");
  await expect(cards.first()).not.toContainText("Porovnat nabídky");
  await page.screenshot({path: test.info().outputPath("home-desktop.png")});
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cards.nth(1)).toBeInViewport();
  await expect(cards.nth(4)).toBeHidden();
  await page.screenshot({path: test.info().outputPath("home-mobile.png")});
  expect((await cards.nth(1).boundingBox())!.y).toBe((await cards.first().boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole("region", { name: "Nejnižší cena za 30 dní" }).getByRole("link", { name: "Zobrazit vše" }).click();
  await expect(page).toHaveURL(/availability=available&price_movement=low_30d/);
  await expect.poll(() => requests.at(-1)?.get("limit")).toBe("24");
  expect(requests.at(-1)?.get("price_movement")).toBe("low_30d");
  expect(requests.at(-1)?.has("count")).toBe(false);
});

test("search and detail distinguish editions and skip retailer promotions", async ({ page }) => {
  await mockSearchPageApi(page);
  const title = "Alpha Game";
  const product = productDetailResponseFromRows([{
    ...baseCatalogRow, seller: "najada", short_description: "▶ Rychlá doprava a více než 40 knihkupectví",
  }]);
  const variants = [{ slug: "alpha-game", language: "und" }, { slug: "alpha-game-cs", language: "cs" }];
  await page.route("**/api/v1/search/suggest?*", route => route.fulfill({ json: {
    rows: variants.map(({ slug, language }) => ({
      ...baseCatalogRow, product_name_normalized: slug, language, category_tags: ["Distributoři", "Hry"],
    })),
  } }));
  await page.route("**/api/v1/products/alpha-game*", route =>
    route.fulfill({ json: { ...product, language: "und", variants } }));
  await page.setViewportSize({ width: 360, height: 800 });
  await page.goto("/deskove-hry");
  await page.getByRole("textbox").fill(title);
  const suggestion = page.getByRole("button", { name: /Alpha Game.*Jazyk neuveden/ });
  await expect(suggestion).not.toContainText("Distributoři");
  await suggestion.click();
  const languages = page.getByRole("navigation", { name: "Jazyk hry" });
  await expect(languages.getByRole("link", { name: "čeština" })).toHaveAttribute("href", "/deskove-hry/alpha-game-cs");
  const heading = page.getByRole("heading", { name: title, exact: true });
  expect((await heading.boundingBox())!.y).toBeLessThan((await languages.boundingBox())!.y);
  await expect(page.getByText(/Rychlá doprava/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Zobrazit nabídku" })).toBeInViewport();
  await page.screenshot({path: test.info().outputPath("detail-mobile.png")});
});
