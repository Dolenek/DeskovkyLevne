import type { ProductRow, SellerSeries, SupplementaryParameter } from "../../types/product";
import { toDateKey } from "../date";
import { normalizeGalleryArray, toNumericPrice, toOptionalText } from "../productTransformPrimitives";
import { extractCategoryTags, normalizeSupplementaryParameters } from "../supplementary";
import { sanitizeExternalHttpsUrl, sanitizeImageUrl } from "../urls";

const sellerPoints = (rows: ProductRow[]): SellerSeries["points"] => {
  const points: SellerSeries["points"] = [];
  for (const row of rows) {
    const price = toNumericPrice(row.price_with_vat);
    const rawDate = row.price_date?.trim() || (row.scraped_at && toDateKey(row.scraped_at));
    if (price === null || !rawDate) continue;
    points.push({ rawDate, price, currency: row.history_currency_code ?? row.currency_code });
  }
  return points
    .sort((left, right) => Date.parse(left.rawDate) - Date.parse(right.rawDate))
    .filter((point, index) => point.rawDate !== points[index - 1]?.rawDate);
};

const sellerPrices = (rows: ProductRow[], points: SellerSeries["points"]) => {
  // A reported null removes an offer. Only omitted legacy fields may use history.
  const price = (key: "first_price" | "previous_price" | "latest_price", fallback: number) => {
    const reported = rows.find(row => row[key] !== undefined);
    return reported ? toNumericPrice(reported[key]) : points.at(fallback)?.price ?? null;
  };
  return {
    firstPrice: price("first_price", 0),
    previousPrice: price("previous_price", -2),
    latestPrice: price("latest_price", -1),
    latestScrapedAt: rows.find(row => row.latest_scraped_at != null)?.latest_scraped_at ??
      points.at(-1)?.rawDate ?? null,
  };
};

const sellerDetails = (rows: ProductRow[]) => {
  // Compact histories repeat the same seller fields on every day. Legacy
  // observations can change either field independently.
  const first = rows[0];
  const sharedDetails = rows.every(row =>
    row.availability_label === first.availability_label &&
    row.supplementary_parameters === first.supplementary_parameters
  );
  let availabilityLabel = first.availability_label ?? null;
  let availabilityAt = -Infinity;
  let parametersAt = -Infinity;
  let supplementaryParameters: SupplementaryParameter[] = [];
  let categoryTags: string[] = [];
  for (const row of sharedDetails ? [first] : rows) {
    const checkedAt = Date.parse(row.scraped_at);
    if (checkedAt >= availabilityAt) {
      availabilityLabel = row.availability_label ?? null;
      availabilityAt = checkedAt;
    }
    if (supplementaryParameters.length && (!Number.isFinite(checkedAt) || checkedAt < parametersAt)) continue;
    const parameters = normalizeSupplementaryParameters(row.supplementary_parameters);
    if (!parameters.length) continue;
    supplementaryParameters = parameters;
    parametersAt = Number.isFinite(checkedAt) ? checkedAt : -Infinity;
    const categories = extractCategoryTags(parameters);
    if (categories.length) categoryTags = categories;
  }
  return { availabilityLabel, supplementaryParameters, categoryTags };
};

const sellerFields = (rows: ProductRow[]) => {
  let url = null;
  let heroImage = null;
  let shortDescription = null;
  let listPrice = null;
  const galleries = new Set<ProductRow["gallery_image_urls"]>();
  for (const row of rows) {
    url ??= sanitizeExternalHttpsUrl(row.source_url);
    heroImage ??= sanitizeImageUrl(row.hero_image_url);
    shortDescription ??= toOptionalText(row.short_description);
    listPrice ??= toNumericPrice(row.list_price_with_vat);
    galleries.add(row.gallery_image_urls);
  }
  const galleryImages = [...new Set([...galleries].flatMap(normalizeGalleryArray))];
  return { url, heroImage, shortDescription, listPrice, galleryImages };
};

export const buildSellerSeries = (seller: string, rows: ProductRow[]): SellerSeries => {
  const first = rows[0];
  const points = sellerPoints(rows);
  return {
    seller,
    productCode: first.product_code ?? null,
    label: first.product_name_original?.trim() || first.product_code?.trim() ||
      first.product_name_normalized?.trim() || "Neznámý produkt",
    currency: rows.find(row => row.currency_code)?.currency_code ?? first.currency_code ?? null,
    points,
    ...sellerPrices(rows, points),
    ...sellerFields(rows),
    ...sellerDetails(rows),
  };
};
