import { expect, test } from "playwright/test";
import { baseCatalogRow, mockSearchPageApi, productDetailResponseFromRows } from "./apiMocks";

const chartModule = "**/src/components/ProductChart.tsx*";
const product = productDetailResponseFromRows([
  { ...baseCatalogRow, seller: "tlamagames", scraped_at: "2026-04-01", price_with_vat: 650 },
  { ...baseCatalogRow, seller: "tlamagames", scraped_at: "2026-07-01", price_with_vat: 499 },
]);

test.beforeEach(async ({ page }) => {
  await mockSearchPageApi(page);
  await page.route("**/api/v1/products/alpha-game*", route => route.fulfill({ json: product }));
});

test("browsing skips the chart and its download does not block the product", async ({ page }) => {
  let chartRequests = 0;
  const download = Promise.withResolvers<void>();
  await page.route(chartModule, async route => {
    chartRequests++;
    await download.promise;
    await route.continue();
  });

  const card = page.getByRole("heading", { name: "Alpha Game", exact: true }).first();
  for (const path of ["/", "/deskove-hry"]) {
    await page.goto(path);
    await expect(card).toBeVisible();
    expect(chartRequests).toBe(0);
  }

  await card.click();
  await expect(page.locator("#nabidky")).toContainText(/499\s*Kč/);
  await expect(page.locator('main [aria-busy="true"]')).toBeVisible();
  await page.getByRole("button", { name: "MAX" }).click();
  await expect(page.getByRole("table", { name: "Cenové statistiky" })).toContainText(/650\s*Kč/);
  expect(chartRequests).toBe(1);
  download.resolve();
  await expect(page.getByRole("application")).toBeVisible();
  await expect(page.getByRole("button", { name: "MAX" })).toHaveAttribute("aria-pressed", "true");
});

test("a failed renderer leaves the offers usable and can recover on reload", async ({ page }) => {
  await page.route(chartModule, route => route.abort(), { times: 1 });
  await page.goto("/deskove-hry/alpha-game");
  await expect(page.getByText("Graf se nepodařilo načíst.")).toBeVisible();
  await expect(page.locator('#nabidky a[target="_blank"]')).toHaveAttribute("href", baseCatalogRow.source_url);
  await expect(page.getByRole("table", { name: "Cenové statistiky" })).toContainText(/499\s*Kč/);
  await page.getByRole("button", { name: "Obnovit stránku" }).click();
  await expect(page.getByRole("application")).toBeVisible();
});
