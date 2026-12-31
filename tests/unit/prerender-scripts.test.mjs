import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_SITE_URL,
  rewritePrerenderOrigin,
} from "../../scripts/prerender-origin.mjs";
import { toFinitePrice } from "../../scripts/prerender-product-previews.mjs";
import { fetchCatalogRows } from "../../scripts/build-catalog.mjs";

test("build reads keep the selected columns and page in slug order", async () => {
  const rows = Array.from({ length: 1001 }, (_, index) => ({ index }));
  const ranges = [];
  const client = {
    from(table) { assert.equal(table, "catalog_slug_state"); return this; },
    select(columns) { assert.equal(columns, "product_name_normalized, latest_scraped_at"); return this; },
    order(key, options) {
      assert.equal(key, "product_name_normalized");
      assert.deepEqual(options, { ascending: true });
      return this;
    },
    range(start, end) {
      ranges.push([start, end]);
      return { data: rows.slice(start, end + 1) };
    },
  };
  const load = (source) => fetchCatalogRows(source, "catalog_slug_state", "product_name_normalized, latest_scraped_at");
  assert.deepEqual(await load(null), []);
  assert.deepEqual(await load(client), rows);
  assert.deepEqual(ranges, [[0, 999], [1000, 1999]]);
  client.range = () => ({ error: { message: "read failed" } });
  await assert.rejects(load(client), /read failed/);
});

test("prerender origin uses the production default without changing relative assets", () => {
  const localOrigin = "http://localhost:4173";
  const html = [
    `<link rel="canonical" href="${localOrigin}/deskove-hry">`,
    `<meta property="og:url" content="${localOrigin}/deskove-hry">`,
    `<script type="application/ld+json">{"url":"${localOrigin}/deskove-hry"}</script>`,
    '<script type="module" src="/assets/app.js"></script>',
  ].join("");

  const rewritten = rewritePrerenderOrigin(html, localOrigin, DEFAULT_SITE_URL);

  assert.equal(rewritten.includes(localOrigin), false);
  assert.equal(rewritten.match(new RegExp(DEFAULT_SITE_URL, "g"))?.length, 3);
  assert.equal(rewritten.includes('src="/assets/app.js"'), true);
});

test("prerender origin accepts a custom deployment origin", () => {
  const rewritten = rewritePrerenderOrigin(
    '<link rel="canonical" href="http://localhost:4173/">',
    "http://localhost:4173/",
    "https://preview.example.com/"
  );

  assert.equal(
    rewritten,
    '<link rel="canonical" href="https://preview.example.com/">'
  );
});

test("SEO price parsing preserves zero and rejects missing or invalid values", () => {
  assert.equal(toFinitePrice(0), 0);
  assert.equal(toFinitePrice("0"), 0);
  assert.equal(toFinitePrice("499.90"), 499.9);
  assert.equal(toFinitePrice(null), null);
  assert.equal(toFinitePrice(undefined), null);
  assert.equal(toFinitePrice("  "), null);
  assert.equal(toFinitePrice("not-a-price"), null);
  assert.equal(toFinitePrice(-1), null);
});
