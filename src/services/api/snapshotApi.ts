import type { ProductRow } from "../../types/product";
import { ApiRequestError, buildApiUrl, fetchApi } from "./client";
import { filterRowsByCode } from "./helpers";
import { PRODUCT_HISTORY_POINTS } from "./config";
import type { ProductDetailResponse } from "./types";

const flattenProductDetail = ({
  product_name_normalized, language, variants, sellers,
}: ProductDetailResponse): ProductRow[] => {
  let nextId = 0;
  return sellers.flatMap(({ product_name, history, ...offer }) => {
    // An undated or unpriced seller still contributes its offer and presentation.
    const points = history.length ? history : [null];
    return points.map(point => ({
      ...offer,
      id: nextId++,
      product_name_normalized,
      product_name_original: product_name,
      language,
      variants,
      price_with_vat: point ? point.price_with_vat : null,
      history_currency_code: point ? point.currency_code : offer.currency_code,
      scraped_at: point ? point.scraped_at : offer.latest_scraped_at ?? "",
      price_date: point ? point.price_date : offer.latest_scraped_at?.slice(0, 10) ?? "",
      snapshot_count: point ? point.snapshot_count : 0,
    }));
  });
};

export const fetchProductDetailBySlug = async (
  productSlug: string,
  signal?: AbortSignal,
): Promise<ProductRow[]> => {
  const slug = productSlug.trim().toLowerCase();
  if (!slug) return [];

  try {
    const url = buildApiUrl(`/products/${encodeURIComponent(slug)}`, {
      history_points: PRODUCT_HISTORY_POINTS > 0 ? PRODUCT_HISTORY_POINTS : null,
    });
    const payload = await fetchApi<ProductDetailResponse | { rows: ProductRow[] }>(url, { signal });
    return filterRowsByCode("rows" in payload ? payload.rows : flattenProductDetail(payload));
  } catch (error) {
    if (error instanceof ApiRequestError && error.status === 404) return [];
    throw error;
  }
};
