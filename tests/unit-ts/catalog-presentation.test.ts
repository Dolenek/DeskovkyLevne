import { expect, test } from "vitest";
import { priceScale } from "../../src/pages/search/searchPriceRange";
import { editionName, gameDescription, usefulCategories } from "../../src/utils/productPresentation";
import { gameSummary, withCatalogFacts } from "../../src/utils/productFacts";
import { compareOffersLabel, stockLabel } from "../../src/utils/sellerCount";
import { formatAvailabilityLabel } from "../../src/utils/availability";

test("the price slider keeps common prices precise and reaches the true maximum", () => {
  const scale = priceScale(0, 99999);
  expect(scale.percent(5000)).toBe(80);
  expect(scale.price(scale.position(999))).toBe(999);
  expect(scale.price(scale.end)).toBe(99999);
  expect(priceScale(100, 1600).position(1350)).toBe(1350);
});

test("cards use compact facts, preserving real editions and missing values", () => {
  const parameters = withCatalogFacts([], { minPlayers: 2, maxPlayers: 4, minPlaytime: 45, minAge: 8 });
  expect(gameSummary(parameters, "cs")).toBe("2–4 hráči · 45+ min · 8+");
  expect(gameSummary([], "en")).toBe("");
  expect(editionName("und", "cs")).toBe("Jazyk neuveden");
  expect(editionName("cs", "en")).toBe("Czech");
  expect(formatAvailabilityLabel("Neznámá dostupnost (2 ks)", "cs")).toBe("Dostupnost neznámá");
  expect(compareOffersLabel(3, "cs")).toBe("Porovnat 3 nabídky");
  expect(stockLabel(2, "cs")).toBe("Skladem ve 2 obchodech");
});

test("seller boilerplate and truncated categories are excluded from presentation", () => {
  expect(usefulCategories(["Distributoři", "Deskové hry", "Hry", "Abstraktní…", "Rodinné hry", "Rodinné"]))
    .toEqual(["Rodinné hry"]);
  expect(gameDescription("▶ Hledáte Azul? ▶ Rychlá doprava")).toBeNull();
  expect(gameDescription(" <b>Azul</b> je hra pro dva až čtyři hráče. ")).toBe("Azul je hra pro dva až čtyři hráče.");
});
