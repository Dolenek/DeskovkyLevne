import { isSellerAvailable, rankedOffers } from "../../shared/availability.mjs";
import type { ProductSeries } from "../types/product";

export { isSellerAvailable };

export const currentOffers = (series: ProductSeries) => rankedOffers(series.sellers);

export const latestOfferCheck = (series: ProductSeries): string | null =>
  series.sellers
    .map((seller) => seller.latestScrapedAt)
    .filter((value): value is string => Boolean(value) && Number.isFinite(Date.parse(value!)))
    .sort((left, right) => Date.parse(right) - Date.parse(left))[0] ?? null;
