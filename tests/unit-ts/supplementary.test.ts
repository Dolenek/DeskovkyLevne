import { expect, test } from "vitest";
import { extractCategoryTags, normalizeSupplementaryParameters } from "../../src/utils/supplementary";

test("structured parameters keep list order, aliases and duplicate names", () => {
  const fields = [
    { label: "1. Min_players", val: 0 },
    { key: "Language", data: [{ text: "CS" }, "", { value: "EN" }] },
    "Language: Edition: original",
    "Age=8",
    { title: "Used", text: false },
  ];
  const expected = [
    { name: "Min players", value: "0" },
    { name: "Language", value: "CS, EN" },
    { name: "Language", value: "Edition: original" },
    { name: "Used", value: "false" },
  ];
  expect(normalizeSupplementaryParameters(fields)).toEqual(expected);
  expect(normalizeSupplementaryParameters(JSON.stringify(fields))).toEqual(expected);
});

test("plain text keeps the last nonempty value and prefers a colon over equals", () => {
  expect(normalizeSupplementaryParameters("Age=6; Age:8; Age=;\r\nSet=A: 2:3")).toEqual([
    { name: "Age", value: "8" },
    { name: "Set=A", value: "2:3" },
  ]);
});

test("game category tags use normalized Czech keys and deduplicate only exact values", () => {
  const fields = { "2. Herní_kategorie": "Zvířata, Čísla; Zvířata", "Herni kategorie": "Akce\nČísla" };
  const parsed = normalizeSupplementaryParameters(JSON.stringify(fields));
  expect(parsed).toEqual(normalizeSupplementaryParameters(fields));
  expect(extractCategoryTags(parsed)).toEqual(["Akce", "Čísla", "Zvířata"]);
});
