import { collectDistinctImages } from "../shared/product-images.mjs";
import { rankedOffers } from "../shared/availability.mjs";
import { buildProductTitle, productDescription, productSchema } from "../shared/product-seo.mjs";
import { fetchCatalogRows } from "./build-catalog.mjs";
import { injectSeoTags, writeHtmlForRouteSync } from "./prerender-product-html.mjs";
import {
  absoluteImageUrl,
  sanitizeImageUrl,
} from "../shared/public-url-safety.mjs";

const fetchProductPreviewRows = (client) =>
  fetchCatalogRows(
    client,
    "catalog_slug_state",
    [
      "product_name_normalized",
      "product_code",
      "product_name",
      "currency_code",
      "hero_image_url",
      "gallery_image_urls",
      "category_tags",
      "seller_count",
    ].join(",")
  );

const fetchSellerPreviewRows = (client) =>
  fetchCatalogRows(
    client,
    "catalog_slug_seller_state",
    [
      "product_name_normalized",
      "seller",
      "product_code",
      "currency_code",
      "availability_label",
      "latest_price",
      "source_url",
      "hero_image_url",
      "gallery_image_urls",
    ].join(",")
  );

const normalizeArray = (value) => {
  if (Array.isArray(value)) {
    return value.filter((entry) => typeof entry === "string");
  }
  if (typeof value === "string" && value.trim()) {
    return [value.trim()];
  }
  return [];
};

const collectProductImages = (productRow, sellerRows) =>
  collectDistinctImages(
    [productRow, ...sellerRows].flatMap((row) => [
      row.hero_image_url,
      ...normalizeArray(row.gallery_image_urls),
    ]),
    sanitizeImageUrl,
  );

export const toFinitePrice = (value) => {
  if (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  ) {
    return null;
  }
  const numericValue = Number(value);
  return Number.isFinite(numericValue) && numericValue >= 0 ? numericValue : null;
};

const priceFormatters = new Map();

const formatPrice = (value, currency) => {
  const code = currency || "CZK";
  if (!priceFormatters.has(code)) {
    priceFormatters.set(code, new Intl.NumberFormat("cs-CZ", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 2,
    }));
  }
  return priceFormatters.get(code).format(value);
};

const productLabel = (productRow) =>
  productRow.product_name?.trim() ||
  productRow.product_code?.trim() ||
  productRow.product_name_normalized?.trim() ||
  "Desková hra";

const buildProductMetadata = (row, sellerRows, siteUrl) => {
  const label = productLabel(row);
  const canonicalUrl = `${siteUrl}/deskove-hry/${encodeURIComponent(row.product_name_normalized.trim())}`;
  const images = collectProductImages(row, sellerRows);
  const sellers = sellerRows.map((seller) => ({
    seller: seller.seller,
    latestPrice: toFinitePrice(seller.latest_price),
    currency: seller.currency_code,
    availabilityLabel: seller.availability_label,
    url: seller.source_url,
  }));
  const lowest = rankedOffers(sellers)[0];
  const price = lowest ? formatPrice(lowest.latestPrice, lowest.currency) : null;
  const description = productDescription(label, Number(row.seller_count) || sellers.length, price);
  const product = {
    label, sellers,
    primaryProductCode: row.product_code,
    slug: row.product_name_normalized,
    currency: row.currency_code,
    categoryTags: normalizeArray(row.category_tags),
  };
  return {
    label, canonicalUrl, description,
    title: buildProductTitle(product),
    imageUrl: absoluteImageUrl(siteUrl, images[0]),
    structuredData: productSchema(product, {
      canonicalUrl, description,
      images: images.map((image) => absoluteImageUrl(siteUrl, image)).filter(Boolean),
    }),
  };
};

const groupSellerRowsBySlug = (sellerRows) => {
  const groupedRows = new Map();
  sellerRows.forEach((sellerRow) => {
    const slug = sellerRow.product_name_normalized?.trim();
    if (!slug) {
      return;
    }
    const existingRows = groupedRows.get(slug) ?? [];
    existingRows.push(sellerRow);
    groupedRows.set(slug, existingRows);
  });
  return groupedRows;
};

export const generateProductPreviewPages = async ({
  client,
  distDir,
  shellHtml,
  siteUrl,
}) => {
  if (!client) {
    return;
  }

  const [productRows, sellerRows] = await Promise.all([
    fetchProductPreviewRows(client),
    fetchSellerPreviewRows(client),
  ]);
  const sellersBySlug = groupSellerRowsBySlug(sellerRows);
  let generatedCount = 0;

  for (const productRow of productRows) {
    const slug = productRow.product_name_normalized?.trim();
    if (!slug) {
      continue;
    }
    const metadata = buildProductMetadata(
      productRow,
      sellersBySlug.get(slug) ?? [],
      siteUrl
    );
    const html = injectSeoTags(shellHtml, metadata);
    writeHtmlForRouteSync(distDir, `/deskove-hry/${encodeURIComponent(slug)}`, html);
    generatedCount += 1;
  }

  console.log(`Generated product SEO previews for ${generatedCount} URLs.`);
};
