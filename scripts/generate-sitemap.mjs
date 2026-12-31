import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createCatalogClient, fetchCatalogRows } from "./build-catalog.mjs";
import { SITE_URL } from "./prerender-origin.mjs";

const client = createCatalogClient();
if (!client) {
  console.warn(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY; generating static-only sitemap."
  );
}

const formatLastmod = (value) => {
  if (!value) {
    return null;
  }
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return date.toISOString();
};

const buildUrl = (pathname) => `${SITE_URL}${pathname}`;

const buildSitemapXml = (entries) => {
  const body = entries
    .map(({ loc, lastmod }) => {
      if (lastmod) {
        return `  <url><loc>${loc}</loc><lastmod>${lastmod}</lastmod></url>`;
      }
      return `  <url><loc>${loc}</loc></url>`;
    })
    .join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n` +
    `<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    `${body}\n` +
    `</urlset>\n`;
};

const run = async () => {
  const slugRows = await fetchCatalogRows(client, "catalog_slug_state", "product_name_normalized, latest_scraped_at");
  const entries = [];
  const staticPaths = ["/", "/deskove-hry"];
  staticPaths.forEach((pathname) => {
    entries.push({ loc: buildUrl(pathname), lastmod: null });
  });

  slugRows.forEach((row) => {
    const slug = row.product_name_normalized?.trim();
    if (!slug) {
      return;
    }
    const loc = buildUrl(`/deskove-hry/${encodeURIComponent(slug)}`);
    entries.push({ loc, lastmod: formatLastmod(row.latest_scraped_at) });
  });

  const xml = buildSitemapXml(entries);
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const rootDir = path.resolve(__dirname, "..");
  const publicDir = path.join(rootDir, "public");
  await mkdir(publicDir, { recursive: true });
  await writeFile(path.join(publicDir, "sitemap.xml"), xml, "utf8");
  console.log(`Sitemap generated with ${entries.length} URLs.`);
};

run().catch((error) => {
  console.error("Failed to generate sitemap:", error);
  process.exit(1);
});
