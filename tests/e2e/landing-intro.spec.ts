import { expect, test } from "playwright/test";
import { baseCatalogRow, mockSearchPageApi, productDetailResponseFromRows } from "./apiMocks";

test("the homepage previews a random game and cycles through the available covers", async ({ page }) => {
  await mockSearchPageApi(page);
  const first = { ...baseCatalogRow, hero_image_url: "/logo.png" };
  const second = { ...first, product_name: "Beta Game", product_name_normalized: "beta-game", latest_price: 599 };
  const broken = { ...first, product_name_normalized: "broken", hero_image_url: "/broken.png" };
  await page.route("**/broken.png", route => route.fulfill({ status: 404 }));
  await page.route("**/api/v1/catalog/featured*", route =>
    route.fulfill({ json: { rows: [broken, first, second] } }));
  await page.route("**/api/v1/products/beta-game*", route =>
    route.fulfill({ json: productDetailResponseFromRows([second]) }));
  await page.goto("/");
  const preview = page.getByRole("complementary", { name: "Tip z katalogu" });
  const catalog = page.getByRole("link", { name: "Procházet katalog" });
  await expect(preview.getByRole("link")).toHaveText("Alpha Game");
  await expect(preview).toContainText(/od 499/);
  await expect(catalog).toHaveAttribute("href", "/deskove-hry");
  expect((await preview.boundingBox())!.x).toBeGreaterThan((await catalog.boundingBox())!.x);
  await page.setViewportSize({ width: 360, height: 800 });
  await preview.getByRole("button", { name: "Další tip" }).click();
  await expect(preview.getByRole("link")).toHaveText("Beta Game");
  await expect(preview).toContainText(/od 599/);
  expect((await preview.boundingBox())!.y).toBeGreaterThan((await catalog.boundingBox())!.y);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(360);
  await preview.click({ position: { x: 55, y: 65 } });
  await expect(page).toHaveURL(/\/deskove-hry\/beta-game$/);
});

test("the catalog and collections still work without a featured game", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.route("**/api/v1/catalog/featured*", route => route.fulfill({ json: { rows: [] } }));
  await page.goto("/levne-deskovky");
  await expect(page.getByRole("heading", { name: "Nově přidané hry" })).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Tip z katalogu" })).toHaveCount(0);
  await page.getByRole("link", { name: "Procházet katalog" }).click();
  await expect(page).toHaveURL(/\/deskove-hry$/);
});

test("the stock count opens the filtered catalog on mobile", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/");
  await expect(page.getByRole("link", { name: "Procházet katalog", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "10 000 skladem" }).click();
  await expect(page).toHaveURL(/\/deskove-hry\?availability=available$/);
});

test("missing overview counts do not prevent browsing the catalog", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.route("**/api/v1/catalog/overview", route => route.fulfill({ json: {} }));
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Nově přidané hry" })).toBeVisible();
  await expect(page.getByText(/her a doplňků/)).toHaveCount(0);
  await expect(page.getByRole("link", { name: /^\d.* skladem$/ })).toHaveCount(0);
  await page.getByRole("link", { name: "Procházet katalog", exact: true }).click();
  await expect(page).toHaveURL(/\/deskove-hry$/);
});
