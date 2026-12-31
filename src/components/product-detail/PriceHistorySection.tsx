import { useMemo, useState, type ComponentType } from "react";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { useTranslation } from "../../hooks/useTranslation";
import type { Translator } from "../../types/i18n";
import type { ProductSeries } from "../../types/product";
import type { LocaleKey } from "../../i18n/translations";
import { buildPriceChartModel } from "../product-chart/chartData";
import type { PriceChartRange, ProductChartProps } from "../product-chart/types";
import { ErrorState } from "../AsyncStates";
import { SkeletonBlock } from "../skeleton/SkeletonBlock";
import { ProductPriceStats } from "./ProductPriceStats";
import { PriceChartLegend } from "../product-chart/PriceChartLegend";

const RANGE_OPTIONS: PriceChartRange[] = ["1M", "3M", "6M", "1R", "MAX"];

const getSellerIds = (series: ProductSeries): string[] =>
  series.sellers.map((seller, index) => seller.seller || `seller-${index}`);

const useHistorySelection = (series: ProductSeries, locale: LocaleKey) => {
  const [selectedRange, setSelectedRange] = useState<PriceChartRange>("3M");
  const [selectedSellerIds, setSelectedSellerIds] = useState<string[]>([]);
  const allSellerIds = useMemo(() => getSellerIds(series), [series]);
  const activeSellerIds = useMemo(() => {
    const existingSelectedIds = selectedSellerIds.filter((id) => allSellerIds.includes(id));
    return new Set(existingSelectedIds.length > 0 ? existingSelectedIds : allSellerIds);
  }, [allSellerIds, selectedSellerIds]);
  const chartModel = useMemo(
    () => buildPriceChartModel(series, locale, selectedRange, activeSellerIds),
    [activeSellerIds, locale, selectedRange, series],
  );

  const toggleSeller = (sellerId: string) => {
    setSelectedSellerIds((currentIds) => {
      const existingIds = currentIds.filter((id) => allSellerIds.includes(id));
      const visibleIds = existingIds.length > 0 ? existingIds : allSellerIds;

      if (!visibleIds.includes(sellerId)) {
        return [...visibleIds, sellerId];
      }

      return visibleIds.length > 1 ? visibleIds.filter((id) => id !== sellerId) : visibleIds;
    });
  };

  return { selectedRange, setSelectedRange, chartModel, toggleSeller };
};

interface HistoryRangeProps {
  selectedRange: PriceChartRange;
  setSelectedRange: (range: PriceChartRange) => void;
  t: Translator;
}

const HistoryRange = ({ selectedRange, setSelectedRange, t }: HistoryRangeProps) => (
  <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
    <h2 className="text-2xl font-semibold text-navy">{t("detailHistoryTitle")}</h2>
    <div
      className="inline-flex w-fit flex-wrap gap-1 rounded-lg border border-line bg-background p-1 text-xs font-bold text-muted"
      aria-label={t("detailHistoryRangeLabel")}
    >
      {RANGE_OPTIONS.map((range) => {
        const active = range === selectedRange;
        return (
          <button
            key={range}
            type="button"
            onClick={() => setSelectedRange(range)}
            aria-pressed={active}
            className={`rounded-md px-3 py-1.5 transition ${
              active ? "bg-white text-primary" : "hover:bg-white hover:text-navy"
            }`}
          >
            {range}
          </button>
        );
      })}
    </div>
  </div>
);

const ChartLoading = ({ model }: ProductChartProps) => {
  const panels = model.axes.length > 2 ? model.axes : model.axes.slice(0, 1);
  return (
    <div className="grid min-w-0 gap-4" aria-busy="true">
      {panels.map(axis => <SkeletonBlock key={axis.currency} className="h-[320px]" />)}
    </div>
  );
};

const ChartError = () => {
  const { t } = useTranslation();
  return (
    <ErrorState message={t("detailChartError")} retryLabel={t("reloadPage")}
      onRetry={() => window.location.reload()} />
  );
};

interface HistoryContentProps {
  series: ProductSeries;
  Chart: ComponentType<ProductChartProps>;
}

const HistoryContent = ({ series, Chart }: HistoryContentProps) => {
  const { locale, t } = useTranslation();
  const { selectedRange, setSelectedRange, chartModel, toggleSeller } = useHistorySelection(series, locale);
  return (
    <section className="min-w-0 rounded-lg border border-line bg-white p-3 sm:p-5">
      <HistoryRange selectedRange={selectedRange} setSelectedRange={setSelectedRange} t={t} />
      {!chartModel.data.length && <p className="py-4 text-muted">{t("detailTimelineEmpty")}</p>}
      {chartModel.axes.length > 0 && (
        <Chart locale={locale} priceLabel={t("price")} dateLabel={t("date")} model={chartModel} />
      )}
      {chartModel.legendItems.length > 0 ? (
        <div className="mt-4">
          <PriceChartLegend items={chartModel.legendItems} locale={locale} onToggleSeller={toggleSeller} />
        </div>
      ) : null}
      <ProductPriceStats model={chartModel} locale={locale} t={t} />
    </section>
  );
};

const loadChart = () => import("../ProductChart");

export const PriceHistorySection = ({ series }: { series: ProductSeries | null }) => {
  // Start the renderer alongside the product request so neither waits for the other.
  const { value: chart, error } = useAsyncResource(loadChart, null);
  if (!series) return null;
  const Chart = chart?.ProductChart ?? (error ? ChartError : ChartLoading);
  return <HistoryContent series={series} Chart={Chart} />;
};
