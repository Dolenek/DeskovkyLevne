import { expect, test } from "playwright/test";
import { productDetailResponseFromRows } from "./apiMocks";
import { mockSearchResults, searchCatalogRows } from "./searchResultsMocks";

for (const width of [390, 1280]) {
  test(`keyboard users can skip to search results without changing history at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockSearchResults(page);
    await page.goto("/");
    const input = page.getByRole("textbox");
    await input.fill("hra");
    await input.press("Enter");
    const first = page.locator('main a[href="/deskove-hry/ceska-hra-1"]');
    await expect(first).toBeVisible();
    const skip = page.getByRole("link", { name: "Přejít na výsledky" });
    await expect(skip).not.toBeInViewport();
    await page.keyboard.press("Tab");
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("region", { name: "Výsledky vyhledávání" })).toBeFocused();
    await page.keyboard.press("Tab");
    await expect(first).toBeFocused();
    await expect(first).toBeInViewport();
    await expect(page).toHaveURL(/\/deskove-hry\?q=hra$/);
    await page.goBack();
    await expect(page).toHaveURL("/");
  });
}

test("Back resumes keyboard browsing at the game that opened the detail", async ({ page }) => {
  await mockSearchResults(page);
  await page.route("**/api/v1/products/*", route => route.fulfill({
    json: productDetailResponseFromRows([searchCatalogRows[17]]),
  }));
  await page.goto("/deskove-hry?q=hra&sort=price_asc");
  const card = page.locator('main a[href="/deskove-hry/ceska-hra-18"]');
  await card.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Česká hra 18");
  await page.goBack();
  await expect(card).toBeFocused();
  await expect(card).toBeInViewport();
  await page.keyboard.press("Tab");
  await expect(page.locator('main a[href="/deskove-hry/ceska-hra-19"]')).toBeFocused();
});

test("delayed catalog results leave the user's new focus alone on Back", async ({ page }) => {
  await mockSearchResults(page);
  await page.goto("/deskove-hry");
  const card = page.locator('main a[href="/deskove-hry/ceska-hra-1"]');
  await card.press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Česká hra 01");
  let releaseResults = () => {};
  const pending = new Promise<void>(resolve => { releaseResults = resolve; });
  await page.route("**/api/v1/catalog?*", async route => {
    await pending;
    await route.fallback();
  });
  await page.goBack();
  await expect(page.getByRole("combobox", { name: "Řazení" })).toBeVisible();
  const input = page.getByRole("textbox");
  await input.focus();
  releaseResults();
  await expect(card).toBeVisible();
  await expect(input).toBeFocused();
});

test("Back never focuses a replacement at a missing game's old position", async ({ page }) => {
  await mockSearchResults(page);
  await page.goto("/deskove-hry");
  await page.locator('main a[href="/deskove-hry/ceska-hra-1"]').press("Enter");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Česká hra 01");
  await page.route("**/api/v1/catalog?*", route => route.fulfill({
    json: { rows: [searchCatalogRows[1]], total: 1 },
  }));
  await page.goBack();
  const replacement = page.locator('main a[href="/deskove-hry/ceska-hra-2"]');
  await expect(replacement).toBeVisible();
  await expect(replacement).not.toBeFocused();
});

test("URL restores selection, sorting, pagination and scroll after visiting a product", async ({ page }) => {
  const requests = await mockSearchResults(page);
  await page.goto("/deskove-hry?q=hra&categories=strategicka&page=6&sort=price_asc");
  await expect(page.getByRole("button", { name: "Stránka 6", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  await expect(page.getByRole("combobox", { name: "Řazení" })).toHaveValue("price_asc");
  await expect.poll(() => requests.at(-1)?.searchParams.get("offset")).toBe("120");
  await expect.poll(() => requests.at(-1)?.searchParams.get("sort")).toBe("price_asc");
  const card = page.locator('main a[href="/deskove-hry/ceska-hra-144"]');
  await card.scrollIntoViewIfNeeded();
  const previousScroll = await page.evaluate(() => window.scrollY);
  await card.click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Česká hra 01");
  await page.goBack();
  await expect(page.getByRole("button", { name: "Stránka 6", exact: true })).toHaveAttribute(
    "aria-current",
    "page",
  );
  expect(previousScroll).toBeGreaterThan(100);
  await expect
    .poll(async () => Math.abs((await page.evaluate(() => window.scrollY)) - previousScroll))
    .toBeLessThan(30);
  await page.reload();
  await expect(page.getByRole("combobox", { name: "Řazení" })).toHaveValue("price_asc");
  await page.getByRole("button", { name: "Odebrat filtr Strategická" }).click();
  await expect.poll(() => requests.at(-1)?.searchParams.has("categories")).toBe(false);
  await expect.poll(() => requests.at(-1)?.searchParams.get("offset")).toBe("0");
  expect(new URL(page.url()).searchParams.get("sort")).toBe("price_asc");
});

test("mobile catalog has one search and a keyboard-accessible filter drawer", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await mockSearchResults(page);
  await page.goto("/deskove-hry");
  await expect(page.getByRole("textbox")).toHaveCount(1);
  await expect(page.getByRole("banner").getByRole("link", { name: "Katalog" })).toBeVisible();
  const filters = page.getByRole("button", { name: "Filtry (0)" });
  await filters.click();
  const dialog = page.getByRole("dialog", { name: "Filtry", exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole("button", { name: "Zobrazit výsledky (175)" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await expect(filters).toBeFocused();
  await page.getByRole("combobox", { name: "Jazyk" }).selectOption("en");
  await expect(page.getByRole("combobox", { name: "Sort by" })).toBeVisible();
});

test("catalog and price bounds share sorted facets while the URL keeps the selection order", async ({ page }) => {
  const pages = await mockSearchResults(page);
  const ranges: URL[] = [];
  await page.route("**/api/v1/meta/price-range**", route => {
    ranges.push(new URL(route.request().url()));
    return route.fulfill({ json: { min_price: 10, max_price: 1000 } });
  });
  await page.goto("/deskove-hry?q=hra&categories=rodinna,party&players=4-plus,1-2&min_price=55&page=2");
  await expect(page.getByRole("slider").first()).toBeVisible();
  const secondPage = page.getByRole("button", { name: "Stránka 2", exact: true });
  await expect(secondPage).toHaveAttribute("aria-current", "page");
  const facets = { categories: "party,rodinna", players: "1-2,4-plus" };
  expect(Object.fromEntries(ranges.at(-1)!.searchParams)).toEqual(facets);
  expect(Object.fromEntries(pages.at(-1)!.searchParams)).toMatchObject({
    ...facets, q: "hra", offset: "24", min_price: "55",
  });
  expect(new URL(page.url()).searchParams.get("categories")).toBe("rodinna,party");

  const initialRanges = ranges.length;
  await page.getByRole("combobox", { name: "Řazení" }).selectOption("discount");
  await expect.poll(() => pages.at(-1)?.searchParams.get("sort")).toBe("discount");
  await page.getByRole("spinbutton").last().fill("899");
  await expect.poll(() => pages.at(-1)?.searchParams.get("max_price")).toBe("899");
  await secondPage.click();
  await expect.poll(() => pages.at(-1)?.searchParams.get("offset")).toBe("24");
  expect(ranges).toHaveLength(initialRanges);

  await page.getByRole("button", { name: "Odebrat filtr 4-plus", exact: true }).click();
  await expect.poll(() => ranges.at(-1)?.searchParams.get("players")).toBe("1-2");
  await expect.poll(() => pages.at(-1)?.searchParams.get("players")).toBe("1-2");
  expect(pages.at(-1)?.searchParams.get("offset")).toBe("0");
});
