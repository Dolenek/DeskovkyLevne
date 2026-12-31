import { expect, test } from "playwright/test";
import { mockSearchPageApi, productDetailResponseFromRows } from "./apiMocks";

const detailRow = {
  id: 1,
  product_code: "P-001",
  product_name_original: "Alpha Game",
  product_name_normalized: "alpha-game",
  currency_code: "CZK",
  availability_label: "Skladem",
  stock_status_label: "Skladem",
  price_with_vat: 499,
  list_price_with_vat: 799,
  source_url: "https://example.com/alpha",
  scraped_at: "2026-01-01",
  hero_image_url: null,
  gallery_image_urls: [],
  short_description: "Detail row",
  supplementary_parameters: [],
  metadata: {},
  seller: "tlamagames",
};

test("root renders landing page and catalog lives at deskove-hry", async ({ page }) => {
  await mockSearchPageApi(page);

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Srovnávač cen deskových her" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Nově přidané hry" })).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Katalog" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Kontakt" })).toHaveCount(0);
  await expect(page.getByText("12 345 her a doplňků")).toBeVisible();
  await expect(page.getByRole("link", { name: "10 000 skladem" })).toBeVisible();
  const landingSearch = page.getByPlaceholder("Zadejte název hry...");
  await landingSearch.fill("alpha");
  await page.keyboard.press("Escape");
  await page.getByRole("banner").getByRole("button", { name: "Vyhledat" }).click();
  await expect(page).toHaveURL(/\/deskove-hry\?q=alpha$/);
  await page.goBack();

  await page.getByRole("button", { name: "English" }).click();
  await expect(page.getByRole("heading", { name: "Board game price comparison" })).toBeVisible();
  await expect(page.getByText("12,345 games & accessories")).toBeVisible();
  await expect(page.getByRole("link", { name: "10,000 in stock" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "New to the catalog" })).toBeVisible();
  await expect(page.getByPlaceholder("Type a product name...")).toBeVisible();

  await page.goto("/deskove-hry");
  await expect(page.getByText(/Board games \(1\)/)).toBeVisible();
  await expect(page.getByRole("banner").getByRole("link", { name: "Catalog" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Sort by" })).toBeVisible();
});

test("returning to the catalog removes product metadata and updates the page language", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.route("**/api/v1/products/alpha-game*", route => route.fulfill({
    json: productDetailResponseFromRows([{ ...detailRow, hero_image_url: "/logo.png" }]),
  }));
  await page.goto("/deskove-hry/alpha-game");
  await expect(page.locator('meta[property="og:image"]')).toHaveAttribute("content", /\/logo\.png$/);
  await expect(page.locator('meta[name="twitter:image:alt"]')).toHaveAttribute("content", "Alpha Game");
  await page.getByRole("banner").getByRole("link", { name: "Katalog" }).click();
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/deskove-hry$/);
  await expect(page.locator('meta[property^="og:image"], meta[name^="twitter:image"]')).toHaveCount(0);
  await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary");
  const catalogSchema = JSON.parse((await page.locator("#seo-jsonld").textContent()) ?? "{}");
  expect(catalogSchema["@type"]).toBe("WebSite");
  await page.getByRole("button", { name: "English" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator('meta[property="og:locale"]')).toHaveAttribute("content", "en_US");
});

test("a stale detail response cannot replace the current product", async ({ page }) => {
  await page.route("**/api/v1/products/**", async (route) => {
    const slug = new URL(route.request().url()).pathname.split("/").at(-1);
    if (slug === "alpha-game") {
      await new Promise((resolve) => setTimeout(resolve, 800));
    }
    const productName = slug === "beta-game" ? "Beta Game" : "Alpha Game";
    const row = {
      ...detailRow,
      product_name_original: productName,
      product_name_normalized: slug,
    };
    await route
      .fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(productDetailResponseFromRows([row])),
      })
      .catch(() => undefined);
  });

  await page.goto("/deskove-hry/alpha-game");
  await page.evaluate(() => {
    window.history.pushState({}, "", "/deskove-hry/beta-game");
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  await expect(page.getByRole("heading", { name: "Beta Game" })).toBeVisible();
  await page.waitForTimeout(900);
  await expect(page).toHaveURL(/\/deskove-hry\/beta-game$/);
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toHaveCount(0);
});

test("product detail route remains slug based under deskove-hry", async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/products/alpha-game") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(productDetailResponseFromRows([detailRow])),
      });
      return;
    }
    if (url.pathname === "/api/v1/catalog") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          rows: [detailRow],
          total: 1,
          total_estimate: 1,
          limit: 8,
          offset: 0,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ rows: [] }),
    });
  });

  await page.goto("/deskove-hry/alpha-game");
  await expect(page.getByRole("heading", { name: "Alpha Game" }).first()).toBeVisible();
});

test("unknown routes render explicit not-found page", async ({ page }) => {
  await page.goto("/this-route-does-not-exist");
  await expect(page.getByText(/Page not found|Stránka nenalezena/)).toBeVisible();
  await expect(page.getByRole("button")).toBeVisible();
});

test("unknown product API response renders product not-found state", async ({ page }) => {
  await page.route("**/api/v1/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/api/v1/products/missing-game") {
      await route.fulfill({
        status: 404,
        contentType: "application/json",
        body: JSON.stringify({ error: "product not found", code: "not_found" }),
      });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: '{"rows":[]}' });
  });

  await page.goto("/deskove-hry/missing-game");
  await expect(page.getByText(/missing-game/)).toBeVisible();
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex,nofollow");
});
