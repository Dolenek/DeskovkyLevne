import type { ProductSeries } from "../types/product";

export const getSeriesDiscountPercent = (series: ProductSeries): number | null => {
  const current = series.latestPrice;
  if (current === null) return null;
  const reference = [series.listPrice, series.previousPrice].find(
    (price): price is number => price !== null && price > current,
  );
  return reference ? Math.round(((reference - current) / reference) * 100) : null;
};
