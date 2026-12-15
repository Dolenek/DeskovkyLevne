import type { ProductSeries } from "../types/product";

export const getSeriesDiscountPercent = (series: ProductSeries): number | null => {
  const drop = series.discount;
  if (!drop || drop.type !== "previous" || series.latestPrice === null || series.latestPrice <= 0 ||
      drop.reference !== series.previousPrice || drop.reference <= series.latestPrice ||
      !Number.isInteger(drop.percent) || drop.percent <= 0 || drop.percent >= 100 ||
      !(Date.parse(drop.expiresAt) >= Date.now())) return null;
  return drop.percent;
};
