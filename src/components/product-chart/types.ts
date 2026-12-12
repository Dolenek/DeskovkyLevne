import type { LocaleKey } from "../../i18n/translations";

export type PriceChartRange = "1M" | "3M" | "6M" | "1R" | "MAX";

export interface SellerChartConfig {
  id: string;
  sellerId: string;
  currentCurrency: boolean;
  label: string;
  color: string;
  currency: string;
  latestPrice: number | null;
  priceMap: Map<string, number>;
}

export interface PriceChartDatum {
  date: string;
  rawDate: string;
  [key: string]: string | number | boolean | undefined;
}

export interface PriceChartLegendItem {
  id: string;
  label: string;
  color: string;
  currency: string | null;
  latestPrice: number | null;
  differenceFromBest: number | null;
  isActive: boolean;
  isBest: boolean;
}

export interface CurrencyAxis {
  currency: string;
  domain: [number, number];
  lines: SellerChartConfig[];
}

export interface PriceChartModel {
  data: PriceChartDatum[];
  activeSellerConfigs: SellerChartConfig[];
  legendItems: PriceChartLegendItem[];
  sellerLabels: Record<string, string>;
  currencyBySeller: Record<string, string | null>;
  axes: CurrencyAxis[];
}

export interface ProductChartProps {
  locale: LocaleKey;
  priceLabel: string;
  dateLabel: string;
  model: PriceChartModel;
}
