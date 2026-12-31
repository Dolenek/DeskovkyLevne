import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { generateProductPreviewPages } from "../../scripts/prerender-product-previews.mjs";

const labels = ["Není skladem", "Not in stock", "Out of stock", "Není&nbsp;skladem",
  "https://schema.org/InStock", "Předobjednávka", "Pre-order", "Na dotaz"];
const expected = ["OutOfStock", "OutOfStock", "OutOfStock", "OutOfStock",
  "InStock", "PreOrder", "PreOrder", undefined];

const catalogClient = (products, sellers) => ({
  from(tableName) {
    return { select() { return this; }, order() { return this; }, async range() {
      return { data: tableName === "catalog_slug_state" ? products : sellers, error: null };
    } };
  },
});

const previewClient = () => {
  const product = { product_name_normalized: "game", product_name: "Game" };
  return catalogClient([product], labels.map((label, index) => ({
    ...product, seller: `shop-${index}`, latest_price: 0, availability_label: label,
  })));
};

test("each preview formats its offer using the right currency and amount", async () => {
  const examples = [
    ["first", "CZK", 1234.5, "1 234,50 Kč"],
    ["euro", "EUR", 0, "0,00 €"],
    ["fallback", null, 499, "499,00 Kč"],
  ];
  const products = examples.map(([slug]) => ({ product_name_normalized: slug, product_name: slug }));
  const sellers = examples.map(([slug, currency, price]) => ({
    product_name_normalized: slug, seller: "tlamagames", availability_label: "Skladem",
    currency_code: currency, latest_price: price,
  }));
  const directory = await mkdtemp(join(tmpdir(), "product-preview-"));
  try {
    await generateProductPreviewPages({
      client: catalogClient(products, sellers), distDir: directory,
      shellHtml: "<html><head></head><body></body></html>", siteUrl: "https://example.com",
    });
    for (const [slug, , , priceText] of examples) {
      const html = await readFile(join(directory, "deskove-hry", slug, "index.html"), "utf8");
      assert.ok(html.includes(`Nejlevněji aktuálně ${priceText}.`));
    }
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("generated product HTML preserves prices and correct availability for every seller", async () => {
  const directory = await mkdtemp(join(tmpdir(), "product-preview-"));
  try {
    await generateProductPreviewPages({ client: previewClient(), distDir: directory,
      shellHtml: "<html><head></head><body></body></html>", siteUrl: "https://example.com" });
    const html = await readFile(join(directory, "deskove-hry/game/index.html"), "utf8");
    const json = html.match(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/)?.[1];
    const product = JSON.parse(json);
    assert.equal(product.offers.length, labels.length);
    product.offers.forEach((offer, index) => {
      assert.equal(offer.price, 0);
      assert.equal(offer.availability, expected[index] && `https://schema.org/${expected[index]}`);
    });
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test("a blocked product route fails preview generation and preserves the existing file", async () => {
  const directory = await mkdtemp(join(tmpdir(), "product-preview-"));
  const blockedPath = join(directory, "deskove-hry");
  try {
    await writeFile(blockedPath, "existing file");
    await assert.rejects(generateProductPreviewPages({
      client: previewClient(), distDir: directory,
      shellHtml: "<html><head></head><body></body></html>", siteUrl: "https://example.com",
    }), error => error.syscall === "mkdir");
    assert.equal(await readFile(blockedPath, "utf8"), "existing file");
  } finally { await rm(directory, { recursive: true, force: true }); }
});
