import { expect, test } from "playwright/test";
import { baseCatalogRow, mockSearchPageApi, productDetailResponseFromRows } from "./apiMocks";

test("the homepage uses a single compact selection with distinct hero and cards", async ({ page }) => {
  await mockSearchPageApi(page);
  const requests: string[] = [];
  const rows = Array.from({ length: 12 }, (_, index) => ({
    ...baseCatalogRow, product_name_normalized: `game-${index}`, product_name: `Game ${index}`,
  }));
  await page.route("**/api/v1/catalog/featured*", async (route) => {
    requests.push(route.request().url());
    await route.fulfill({ json: { rows } });
  });
  await page.goto("/");
  const products = page.locator('main a[href^="/deskove-hry/game-"]');
  await expect(products).toHaveCount(5);
  const paths = await products.evaluateAll((links) => links.map((link) => link.getAttribute("href")));
  expect(new Set(paths).size).toBe(5);
  expect(requests.every((url) => !url.includes("random_seed"))).toBe(true);
  await expect(products.nth(1)).toContainText(/od 499/);
  await expect(products.nth(1)).toContainText("Skladem");
  await expect(products.nth(1)).toContainText("Porovnat nabídky");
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
