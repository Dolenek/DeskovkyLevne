import { expect, test, type Page } from "playwright/test";
import { baseCatalogRow, productDetailResponseFromRows } from "./apiMocks";

const cover = "https://cdn.xzone.cz/p/games/kittens/kittens-900w.png";
const smallCover = cover.replace("900w", "375w");
const anotherPhoto = cover.replace("900w", "607-375w");
const secondStore = "https://example.com/box.jpg";
const details = "https://example.com/cards.jpg";

const openGallery = async (page: Page, gallery: string[]) => {
  const product = productDetailResponseFromRows([{
    ...baseCatalogRow, seller: "xzone", hero_image_url: cover, gallery_image_urls: gallery,
  }]);
  await page.route("**/api/v1/**", route => route.fulfill({
    json: route.request().url().includes("/products/alpha-game") ? product : { rows: [] },
  }));
  await page.goto("/deskove-hry/alpha-game");
  await expect(page.getByRole("heading", { name: "Alpha Game" })).toBeVisible();
};

test("gallery keeps one size per Xzone photo and allows switching photos", async ({ page }) => {
  await page.route("https://cdn.xzone.cz/**", route => route.fulfill({ path: "public/logo.png" }));
  await openGallery(page, [smallCover, anotherPhoto]);
  await expect(page.locator(".snap-x img")).toHaveCount(2);
  await expect(page.locator('main img[src*="kittens-375w"]')).toHaveCount(0);
  const next = page.getByRole("button", { name: "Zobrazit obrázek 2 z 2" });
  await next.click();
  await expect(next).toHaveAttribute("aria-current", "true");
  await expect(page.locator(".snap-x img").last()).toHaveAttribute("src", anotherPhoto);
});

test("gallery removes failed images and one-pixel placeholders from slides and thumbnails", async ({ page }) => {
  await page.route("https://cdn.xzone.cz/**", route => route.fulfill({ status: 404 }));
  await page.route("https://example.com/**", route => route.fulfill({ path: "public/logo.png" }));
  await page.route("https://example.com/pixel.gif", route => route.fulfill({
    contentType: "image/gif", body: Buffer.from("R0lGODlhAQABAIAAAAAAAP///ywAAAAAAQABAAACAUwAOw==", "base64"),
  }));
  await openGallery(page, [smallCover, "https://example.com/pixel.gif", secondStore, details]);
  await expect(page.locator(".snap-x img")).toHaveCount(2);
  await expect(page.locator(".snap-x img").first()).toHaveAttribute("src", secondStore);
  await expect(page.getByRole("button", { name: "Zobrazit obrázek 1 z 2" })).toHaveAttribute("aria-current", "true");
  await expect(page.locator('main img[src*="xzone.cz"], main img[src*="pixel.gif"]')).toHaveCount(0);
});

test("gallery falls back to the product initial when every image fails", async ({ page }) => {
  await page.route("https://cdn.xzone.cz/**", route => route.abort());
  await openGallery(page, [smallCover]);
  await expect(page.locator(".snap-x")).toHaveText("A");
  await expect(page.locator(".snap-x img")).toHaveCount(0);
});
