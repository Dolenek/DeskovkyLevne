import type { PriceChartModel } from "./types";

export const visibleSellerStats = ({ data: dates, activeSellerConfigs }: PriceChartModel) =>
  activeSellerConfigs
    .filter((line) => line.currentCurrency || dates.some((day) => typeof day[line.id] === "number"))
    .map(({ id, label, currency, color, latestPrice }) => {
      const prices = dates.map((date) => date[id])
        .filter((price): price is number => typeof price === "number" && Number.isFinite(price));
      const minimum = prices.length ? Math.min(...prices) : null;
      const maximum = prices.length ? Math.max(...prices) : null;
      const average = prices.length ? prices.reduce((sum, price) => sum + price, 0) / prices.length : null;
      const difference = latestPrice !== null && minimum !== null
        ? Math.round((latestPrice - minimum) * 100) / 100 : null;
      return { id, label, currency, color, latestPrice, minimum, maximum, average, difference, count: prices.length };
    });

export type SellerStats = ReturnType<typeof visibleSellerStats>[number];
