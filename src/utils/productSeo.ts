import { productDescription, productSchema } from "../../shared/product-seo.mjs";
import type { LocaleKey } from "../i18n/translations";
import type { ProductSeries } from "../types/product";
import { formatPrice } from "./numberFormat";
import { collectProductImageUrls } from "./productImages";
import { currentOffers } from "./productOffers";
import { getSellerDisplayName } from "./sellers";
import { buildAbsoluteUrl } from "./urls";

export { buildProductTitle } from "../../shared/product-seo.mjs";

export const buildProductSeoDescription = (series: ProductSeries, locale: LocaleKey) => {
  const lowest = currentOffers(series)[0];
  const price = formatPrice(lowest?.latestPrice ?? null, lowest?.currency ?? series.currency, locale);
  return productDescription(series.label, series.sellers.length, price === "--" ? null : price, locale);
};

export const buildProductStructuredData = (
  series: ProductSeries, canonicalUrl: string, locale: LocaleKey, description: string,
) => {
  const images = collectProductImageUrls(series)
    .slice(0, 8)
    .map(image => buildAbsoluteUrl(image) ?? image)
    .filter(Boolean);
  return productSchema(series, { canonicalUrl, description, images, locale, sellerName: getSellerDisplayName });
};
