import { expect, test } from "playwright/test";
import { mockSearchResults } from "./searchResultsMocks";

test("Escape from a suggestion returns to editing without submitting", async ({ page }) => {
  await mockSearchResults(page);
  await page.goto("/deskove-hry");
  const input = page.getByRole("textbox");
  await input.fill("hra");
  const suggestion = page.getByRole("button", { name: /Česká hra 01/ });
  await suggestion.press("Escape");
  await expect(suggestion).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("hra");
  await expect(page).toHaveURL("/deskove-hry");
  await page.keyboard.type(" 01");
  await suggestion.press("Enter");
  await expect(page).toHaveURL("/deskove-hry/ceska-hra-1");
});

test("Tab from the last suggestion exposes the focused catalog control", async ({ page }) => {
  await mockSearchResults(page);
  await page.goto("/deskove-hry?q=hra");
  await page.getByRole("textbox").focus();
  const suggestion = page.getByRole("button", { name: /Česká hra 01/ });
  await suggestion.press("Tab");
  const sort = page.getByRole("combobox", { name: "Řazení" });
  await expect(sort).toBeFocused();
  await expect(suggestion).toHaveCount(0);
  await sort.click({ trial: true });
  await expect(page.getByRole("textbox")).toHaveValue("hra");
});

test("Escape while typing prevents a delayed panel from opening", async ({ page }) => {
  await mockSearchResults(page);
  await page.clock.install();
  await page.goto("/deskove-hry");
  const input = page.getByRole("textbox");
  await input.fill("hra");
  await input.press("Escape");
  await page.clock.runFor(500);
  await expect(page.getByRole("button", { name: "Zavřít vyhledávání" })).toHaveCount(0);
  await expect(input).toBeFocused();
  await expect(input).toHaveValue("hra");
});
