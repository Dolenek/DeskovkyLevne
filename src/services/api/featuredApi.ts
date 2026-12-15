import type { ProductCatalogIndexRow } from "../../types/product";
import { buildSeriesFromCatalogIndexRow } from "../../utils/catalogTransforms";
import { buildApiUrl, fetchApi } from "./client";
import { FILTER_CODES } from "./config";

type FeaturedRow = Pick<ProductCatalogIndexRow,
  "product_name_normalized" | "product_name" | "currency_code" | "availability_label" |
  "discount" | "latest_price" | "previous_price" | "list_price_with_vat" | "hero_image_url" |
  "category_tags" | "seller_count"
>;

const toFeaturedProduct = (row: FeaturedRow) => buildSeriesFromCatalogIndexRow({
  ...row,
  product_code: null,
  first_price: null,
  stock_status_label: null,
  source_url: null,
  latest_scraped_at: null,
  short_description: null,
});

export const fetchFeaturedProducts = async (signal: AbortSignal) => {
  const url = buildApiUrl("/catalog/featured", {
    product_codes: FILTER_CODES.length ? FILTER_CODES.join(",") : null,
  });
  const response = await fetchApi<{ rows: FeaturedRow[] }>(url, { signal });
  return response.rows.map(toFeaturedProduct);
};
