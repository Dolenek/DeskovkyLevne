import { compareOfferCurrencies } from "../../../shared/availability.mjs";
import type { ProductSeries, SellerSeries } from "../../types/product";
import { getSellerDisplayName } from "../../utils/sellers";
import type { CurrencyAxis, PriceChartDatum, SellerChartConfig } from "./types";

const SELLER_COLORS = ["#079455", "#f97316", "#0b6b5b", "#2563eb", "#9333ea", "#c026d3", "#64748b"];

const sellerLines = (seller: SellerSeries, index: number): SellerChartConfig[] => {
  const sellerId = seller.seller || `seller-${index}`;
  const current = seller.currency ?? "XXX";
  const history = new Map<string, Map<string, number>>([[current, new Map()]]);
  for (const point of seller.points) {
    const currency = point.currency ?? current;
    const prices = history.get(currency) ?? new Map<string, number>();
    prices.set(point.rawDate, point.price);
    history.set(currency, prices);
  }
  return Array.from(history, ([currency, priceMap]) => ({
    id: `line_${index}_${currency}`,
    sellerId,
    label: getSellerDisplayName(sellerId),
    color: SELLER_COLORS[index % SELLER_COLORS.length],
    currentCurrency: currency === current,
    currency,
    latestPrice: currency === current ? seller.latestPrice : null,
    priceMap,
  }));
};

export const buildSellerConfigs = (series: ProductSeries) => series.sellers.flatMap(sellerLines);

const priceDomain = (prices: number[]): [number, number] => {
  const minimum = Math.min(...prices);
  const maximum = Math.max(...prices);
  const step = maximum < 100 ? 1 : 10;
  const padding = Math.max(step, (maximum - minimum) * 0.08);
  const lower = Math.max(0, Math.floor((minimum - padding) / step) * step);
  const upper = Math.ceil((maximum + padding) / step) * step;
  return [lower, upper];
};

export const buildCurrencyAxes = (dates: PriceChartDatum[], configs: SellerChartConfig[]): CurrencyAxis[] => {
  const currencies = Array.from(new Set(configs.map((line) => line.currency))).sort(compareOfferCurrencies);
  return currencies.flatMap((currency) => {
    const lines = configs.filter((line) => line.currency === currency);
    const prices = dates.flatMap((date) => lines.map((line) => date[line.id]))
      .filter((price): price is number => typeof price === "number" && Number.isFinite(price));
    return prices.length ? [{ currency, lines, domain: priceDomain(prices) }] : [];
  });
};
