import { compareOfferCurrencies } from "../../../shared/availability.mjs";
import { currentOffers } from "../../utils/productOffers";
import type { LocaleKey } from "../../i18n/translations";
import type { ProductSeries } from "../../types/product";
import { formatDateLabel } from "../../utils/date";
import { buildCurrencyAxes, buildSellerConfigs } from "./currencyAxes";
import type {
  PriceChartDatum,
  PriceChartLegendItem,
  PriceChartModel,
  PriceChartRange,
  SellerChartConfig,
} from "./types";

const RANGE_DAYS: Record<Exclude<PriceChartRange, "MAX">, number> = {
  "1M": 31,
  "3M": 92,
  "6M": 183,
  "1R": 366,
};

const DAY_MS = 24 * 60 * 60 * 1000;
const filterDatesByRange = (dates: string[], range: PriceChartRange): string[] => {
  if (range === "MAX" || dates.length === 0) {
    return dates;
  }

  const latestTimestamp = Math.max(...dates.map((date) => new Date(date).getTime()));
  if (!Number.isFinite(latestTimestamp)) {
    return dates;
  }

  const minimumTimestamp = latestTimestamp - RANGE_DAYS[range] * DAY_MS;
  const filteredDates = dates.filter((date) => {
    const timestamp = new Date(date).getTime();
    return Number.isFinite(timestamp) && timestamp >= minimumTimestamp;
  });

  return filteredDates.length > 0 ? filteredDates : dates.slice(-1);
};

const getVisibleDates = (sellerConfigs: SellerChartConfig[], range: PriceChartRange): string[] => {
  const dateSet = new Set<string>();
  sellerConfigs.forEach((config) => {
    config.priceMap.forEach((_, date) => dateSet.add(date));
  });

  const sortedDates = Array.from(dateSet).sort(
    (leftDate, rightDate) => new Date(leftDate).getTime() - new Date(rightDate).getTime()
  );

  return filterDatesByRange(sortedDates, range);
};

const buildData = (
  sellerConfigs: SellerChartConfig[],
  locale: LocaleKey,
  range: PriceChartRange
): PriceChartDatum[] => {
  const visibleDates = getVisibleDates(sellerConfigs, range);

  return visibleDates.map((rawDate) => {
    const entry: PriceChartDatum = {
      date: formatDateLabel(rawDate, locale),
      rawDate,
    };

    sellerConfigs.forEach((config) => {
      const value = config.priceMap.get(rawDate);
      if (typeof value === "number") {
        entry[config.id] = value;
      }
    });

    return entry;
  });
};

const markLatestVisiblePoints = (data: PriceChartDatum[], sellerConfigs: SellerChartConfig[]): void => {
  sellerConfigs.forEach((config) => {
    const latestDatum = [...data].reverse().find((entry) => typeof entry[config.id] === "number");
    if (latestDatum) {
      latestDatum[`${config.id}IsLatest`] = true;
    }
  });
};

const buildLegendItems = (
  sellerConfigs: SellerChartConfig[],
  activeSellerIds: Set<string>,
  bestOffer: ProductSeries["sellers"][number] | undefined,
): PriceChartLegendItem[] => {
  const bestPrice = bestOffer?.latestPrice ?? null;
  return sellerConfigs
    .filter((config) => config.currentCurrency)
    .map((config) => ({
      id: config.sellerId,
      label: config.label,
      color: config.color,
      currency: config.currency,
      latestPrice: config.latestPrice,
      differenceFromBest:
        bestPrice !== null && config.latestPrice !== null && config.currency === bestOffer?.currency
          ? Math.max(0, config.latestPrice - bestPrice) : null,
      isActive: activeSellerIds.has(config.sellerId),
      isBest: config.sellerId === bestOffer?.seller,
    }))
    .sort((left, right) => {
      const leftPrice = left.latestPrice ?? Number.POSITIVE_INFINITY;
      const rightPrice = right.latestPrice ?? Number.POSITIVE_INFINITY;
      return compareOfferCurrencies(left.currency, right.currency) || leftPrice - rightPrice || left.label.localeCompare(right.label);
    });
};

export const buildPriceChartModel = (
  series: ProductSeries,
  locale: LocaleKey,
  range: PriceChartRange,
  activeSellerIds: Set<string>
): PriceChartModel => {
  const allSellerConfigs = buildSellerConfigs(series);
  const activeSellerConfigs = allSellerConfigs.filter((config) => activeSellerIds.has(config.sellerId));
  const data = buildData(activeSellerConfigs, locale, range);
  markLatestVisiblePoints(data, activeSellerConfigs);
  const sellerLabels: Record<string, string> = {};
  const currencyBySeller: Record<string, string | null> = {};

  allSellerConfigs.forEach((config) => {
    sellerLabels[config.id] = config.label;
    currencyBySeller[config.id] = config.currency;
  });

  return {
    data,
    activeSellerConfigs,
    legendItems: buildLegendItems(allSellerConfigs, activeSellerIds, currentOffers(series)[0]),
    sellerLabels,
    currencyBySeller,
    axes: buildCurrencyAxes(data, activeSellerConfigs),
  };
};
