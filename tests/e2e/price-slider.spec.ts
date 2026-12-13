import { expect, test, type Page } from "playwright/test";
import { mockSearchPageApi } from "./apiMocks";

const priceFields = (page: Page) => ({
  min: page.getByRole("spinbutton", { name: "Cena od" }),
  max: page.getByRole("spinbutton", { name: "Cena do" }),
});

const sliderTrack = async (page: Page) => {
  const track = page.locator(".price-range-slider:visible");
  await expect(track).toBeVisible();
  const bounds = (await track.boundingBox())!;
  return { left: bounds.x, right: bounds.x + bounds.width, y: bounds.y + bounds.height / 2 };
};

const drag = async (page: Page, start: number, end: number, y: number) => {
  await page.mouse.move(start, y);
  await page.mouse.down();
  await page.mouse.move(end, y, { steps: 8 });
  await page.mouse.up();
};

test("dragging either price handle changes only its own bound", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.goto("/deskove-hry");
  const { left, right, y } = await sliderTrack(page);
  const { min, max } = priceFields(page);
  await drag(page, right - 9, right - 60, y);
  await expect(min).toHaveValue("");
  await expect(max).toHaveValue(/\d+/);
  const upper = await max.inputValue();
  expect(Number(upper)).toBeLessThan(1999);
  await expect(page).toHaveURL(new RegExp(`max_price=${upper}`));
  await drag(page, left + 9, left + 48, y);
  await expect(max).toHaveValue(upper);
  expect(Number(await min.inputValue())).toBeGreaterThan(149);
});

test("price handles cannot cross and remain usable at the same price", async ({ page }) => {
  await mockSearchPageApi(page);
  await page.goto("/deskove-hry?min_price=700");
  const { left, right, y } = await sliderTrack(page);
  const { min, max } = priceFields(page);
  await drag(page, right - 9, left, y);
  await expect(min).toHaveValue("700");
  await expect(max).toHaveValue("700");
  await page.mouse.click(right - 25, y);
  await expect(min).toHaveValue("700");
  expect(Number(await max.inputValue())).toBeGreaterThan(700);
  await page.getByRole("slider", { name: "Cena do" }).press("Home");
  await expect(max).toHaveValue("700");
});

test.describe("mobile price range", () => {
  test.use({ hasTouch: true, viewport: { width: 390, height: 844 } });

  test("tapping each side of the track updates the closer handle", async ({ page }) => {
    await mockSearchPageApi(page);
    await page.goto("/deskove-hry");
    await page.getByRole("button", { name: "Filtry (0)" }).click();
    const { left, right, y } = await sliderTrack(page);
    const { min, max } = priceFields(page);
    await page.touchscreen.tap(right - 55, y);
    await expect(min).toHaveValue("");
    await expect(max).toHaveValue(/\d+/);
    const upper = await max.inputValue();
    await page.touchscreen.tap(left + 55, y);
    await expect(min).toHaveValue(/\d+/);
    await expect(max).toHaveValue(upper);
  });
});
