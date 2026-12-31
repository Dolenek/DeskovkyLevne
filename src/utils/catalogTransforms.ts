import type {
  CatalogSearchRow, ProductCatalogIndexRow, ProductSearchResult, ProductSeries, SellerSeries,
} from "../types/product";
import { normalizeGalleryArray, slugify, toNumericPrice, toOptionalText } from "./productTransformPrimitives";
import { extractCategoryTags, normalizeSupplementaryParameters } from "./supplementary";
import { withCatalogFacts } from "./productFacts";
import { sanitizeExternalHttpsUrl, sanitizeImageUrl } from "./urls";

const toPointArray = (entries: ProductCatalogIndexRow["price_points"]): SellerSeries["points"] => {
  if (!Array.isArray(entries)) return [];
  return entries.flatMap(entry => {
    if (typeof entry?.rawDate !== "string" || !entry.rawDate) return [];
    const price = toNumericPrice(entry.price);
    return price === null ? [] : [{ rawDate: entry.rawDate, price }];
  });
};

const resolveCatalogSlug = (row: CatalogSearchRow, originalName?: string | null) =>
  row.product_name_normalized?.trim().toLowerCase() ||
  slugify((row.product_name ?? originalName ?? "").trim()) || "unknown";

const catalogFields = (row: CatalogSearchRow) => ({
  currency: row.currency_code ?? null,
  availabilityLabel: row.availability_label ?? null,
  latestPrice: toNumericPrice(row.latest_price),
  heroImage: sanitizeImageUrl(row.hero_image_url),
  galleryImages: normalizeGalleryArray(row.gallery_image_urls),
  categoryTags: Array.isArray(row.category_tags)
    ? row.category_tags.filter(tag => typeof tag === "string" && tag.trim().length > 0)
    : [],
});

const catalogSeller = (row: ProductCatalogIndexRow): SellerSeries => {
  const fields = catalogFields(row);
  const supplementaryParameters = normalizeSupplementaryParameters(row.supplementary_parameters);
  return {
    ...fields,
    seller: row.offer_seller ?? (row.metadata?.seller as string | undefined) ?? "catalog",
    productCode: row.product_code ?? null,
    label: row.product_name_original?.trim() ?? row.product_name?.trim() ??
      row.product_code ?? row.product_name_normalized ?? "Neznámý produkt",
    url: sanitizeExternalHttpsUrl(row.source_url),
    listPrice: toNumericPrice(row.list_price_with_vat),
    shortDescription: toOptionalText(row.short_description),
    supplementaryParameters,
    categoryTags: fields.categoryTags.length ? fields.categoryTags : extractCategoryTags(supplementaryParameters),
    points: toPointArray(row.price_points),
    firstPrice: toNumericPrice(row.first_price),
    previousPrice: toNumericPrice(row.previous_price),
    latestScrapedAt: row.latest_scraped_at ?? null,
  };
};

export const buildSeriesFromCatalogIndexRow = (row: ProductCatalogIndexRow): ProductSeries => {
  const offer = catalogSeller(row);
  const { seller: primarySeller, productCode: primaryProductCode, ...fields } = offer;
  return {
    ...fields,
    slug: resolveCatalogSlug(row, row.product_name_original),
    discount: row.discount ?? null,
    language: typeof row.metadata?.gameLanguage === "string" ? row.metadata.gameLanguage : undefined,
    primarySeller,
    primaryProductCode,
    supplementaryParameters: withCatalogFacts(offer.supplementaryParameters, row.metadata),
    sellers: [offer],
    sellerCount: row.seller_count ?? 1,
  };
};

export const buildSearchResultFromCatalogRow = (row: CatalogSearchRow): ProductSearchResult => ({
  ...catalogFields(row),
  slug: resolveCatalogSlug(row),
  language: row.language,
  label: row.product_name?.trim() || row.product_code?.trim() || "Neznámý produkt",
  primaryProductCode: row.product_code ?? null,
  sellerCount: row.seller_count ?? null,
});
