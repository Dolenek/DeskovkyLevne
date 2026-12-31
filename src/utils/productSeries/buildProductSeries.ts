import type { ProductRow, ProductSeries, SellerSeries } from "../../types/product";
import { gameDescription, usefulCategories } from "../productPresentation";
import { slugify } from "../productTransformPrimitives";
import { buildSellerSeries } from "./sellerSeries";

const resolveSlug = (row: ProductRow) =>
  row.product_name_normalized?.trim().toLowerCase() ||
  row.product_code?.trim().toLowerCase() ||
  slugify(row.product_name_original?.trim() ?? "");

const sellerId = (row: ProductRow) => row.seller?.trim().toLowerCase() || "unknown";

const groupRows = (rows: ProductRow[], keyOf: (row: ProductRow) => string) => {
  const groups = new Map<string, ProductRow[]>();
  for (const row of rows) {
    const key = keyOf(row);
    if (!key) continue;
    const group = groups.get(key);
    if (group) group.push(row);
    else groups.set(key, [row]);
  }
  return groups;
};

const sellerPriority = ["tlamagames", "tlamagase", "planetaher"];

const sellerRank = (seller: SellerSeries) => {
  const rank = sellerPriority.indexOf(seller.seller);
  return rank === -1 ? sellerPriority.length : rank;
};

const compareLabels = (left: { label: string }, right: { label: string }) =>
  left.label.localeCompare(right.label, "cs");

const buildProduct = (slug: string, rows: ProductRow[]): ProductSeries => {
  const sellers = Array.from(groupRows(rows, sellerId), ([id, sellerRows]) => buildSellerSeries(id, sellerRows))
    .sort((left, right) => sellerRank(left) - sellerRank(right) || compareLabels(left, right));
  const { seller: primarySeller, productCode: primaryProductCode, ...primary } = sellers[0];
  const categories = [...new Set(sellers.flatMap(seller => seller.categoryTags))];
  return {
    ...primary,
    slug,
    language: rows[0].language,
    variants: rows[0].variants,
    sellers,
    primarySeller,
    primaryProductCode,
    sellerCount: sellers.length,
    heroImage: sellers.find(seller => seller.heroImage)?.heroImage ?? null,
    shortDescription: sellers.map(seller => gameDescription(seller.shortDescription)).find(Boolean) ?? null,
    galleryImages: [...new Set(sellers.flatMap(seller => seller.galleryImages ?? []))],
    categoryTags: usefulCategories(categories.sort((left, right) => left.localeCompare(right, "cs"))),
  };
};

export const buildProductSeries = (rows: ProductRow[]): ProductSeries[] =>
  Array.from(groupRows(rows, resolveSlug), ([slug, productRows]) => buildProduct(slug, productRows))
    .sort(compareLabels);
