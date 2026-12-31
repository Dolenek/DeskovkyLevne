import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { socialTags } from "../shared/social-tags.mjs";

export const writeHtmlForRoute = async (distDir, routePath, html) => {
  const directory = path.join(distDir, routePath.replace(/^\/+/, ""));
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, "index.html"), html, "utf8");
};

const escapeHtml = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");

const serializeJsonLd = (value) =>
  JSON.stringify(value).replace(/</g, "\\u003c");

const tag = (name, attrs) => {
  const attributes = Object.entries(attrs)
    .filter(([, value]) => value)
    .map(([key, value]) => `${key}="${escapeHtml(value)}"`)
    .join(" ");
  return `  <${name} ${attributes}>`;
};

const buildSeoHeadTags = (metadata) => {
  const social = socialTags({ ...metadata, imageAlt: metadata.label, type: "product", locale: "cs" });
  return [
    `  <title>${escapeHtml(metadata.title)}</title>`,
    tag("meta", { name: "description", content: metadata.description }),
    tag("meta", { name: "robots", content: "index,follow" }),
    tag("link", { rel: "canonical", href: metadata.canonicalUrl }),
    ...social.map(([attribute, key, content]) => tag("meta", { [attribute]: key, content })),
    `  <script type="application/ld+json" id="seo-jsonld">${serializeJsonLd(
      metadata.structuredData
    )}</script>`,
  ].join("\n");
};

const removeExistingSeoTags = (html) =>
  html
    .replace(/<title>[\s\S]*?<\/title>\s*/i, "")
    .replace(/\s*<meta\s+(?:name|property)=["'](?:description|keywords|robots|twitter:[^"']+|og:[^"']+)["'][^>]*>\s*/gi, "")
    .replace(/\s*<link\s+rel=["']canonical["'][^>]*>\s*/gi, "")
    .replace(/\s*<script\s+type=["']application\/ld\+json["']\s+id=["']seo-jsonld["'][\s\S]*?<\/script>\s*/gi, "");

export const injectSeoTags = (html, metadata) => {
  const withoutSeo = removeExistingSeoTags(html);
  return withoutSeo.replace("</head>", `${buildSeoHeadTags(metadata)}\n</head>`);
};
