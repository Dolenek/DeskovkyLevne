import type { LocaleKey } from "../../i18n/translations";
import type { Translator } from "../../types/i18n";
import { formatPrice } from "../../utils/numberFormat";
import { visibleSellerStats, type SellerStats } from "../product-chart/sellerStats";
import type { PriceChartModel } from "../product-chart/types";

interface StatsLabels {
  locale: LocaleKey;
  t: Translator;
}

const comparisonText = (row: SellerStats, { t, locale }: StatsLabels) => {
  if (!row.count) return t("detailStatsNoRecord");
  if (row.count === 1 && (row.difference === null || row.difference === 0)) return t("detailStatsSingle");
  if (row.difference === null) return "—";
  if (row.difference === 0) return t("detailStatsAtLow");
  const amount = formatPrice(Math.abs(row.difference), row.currency, locale);
  return row.difference > 0 ? `+${amount}` : `−${amount}`;
};

const StatsRow = ({ row, ...labels }: StatsLabels & { row: SellerStats }) => {
  const { t, locale } = labels;
  const price = (value: number | null) => value === null ? "—" : formatPrice(value, row.currency, locale);
  const atLow = row.count > 1 && row.difference !== null && row.difference <= 0;
  return (
    <tr className="grid grid-cols-3 gap-y-3 rounded-lg border border-line p-4 lg:table-row lg:border-x-0 lg:border-b-0">
      <th scope="row" className="col-span-2 text-left lg:px-4 lg:py-4">
        <span className="inline-flex items-center gap-2 break-all">
          <span aria-hidden className="h-3 w-3 shrink-0 rounded-full" style={{ backgroundColor: row.color }} />
          {row.label}
        </span>
      </th>
      <td className="text-right font-semibold text-primary lg:px-4">
        <span className="sr-only lg:hidden">{t("detailStatsCurrent")} </span>{price(row.latestPrice)}
      </td>
      {[
        { label: t("detailStatsLowest"), value: row.minimum },
        { label: t("detailStatsAverage"), value: row.average },
        { label: t("detailStatsHighest"), value: row.maximum },
      ].map(({ label, value }) => (
        <td key={label} className="text-center font-semibold lg:px-4 lg:text-right">
          <span className="block text-xs text-muted lg:hidden">{label}</span>{price(value)}
        </td>
      ))}
      <td className={`col-span-3 text-right text-xs font-bold lg:px-4 ${atLow ? "text-primary" : "text-muted"}`}>
        <span className="float-left lg:hidden">{t("detailStatsDifference")}</span>
        {comparisonText(row, labels)}
      </td>
    </tr>
  );
};

const dateSpan = (model: PriceChartModel) => {
  const first = model.data[0]?.date;
  const last = model.data.at(-1)?.date;
  return first === last ? first : `${first} – ${last}`;
};

export const ProductPriceStats = ({ model, ...labels }: StatsLabels & { model: PriceChartModel }) => {
  const { t } = labels;
  const headings = ["sellerOfferShop", "detailStatsCurrent", "detailStatsLowest",
    "detailStatsAverage", "detailStatsHighest", "detailStatsDifference"] as const;
  return (
    <div className="mt-6 border-t border-line pt-5">
      <div className="mb-3 flex flex-wrap items-baseline justify-between gap-1">
        <h3 className="text-lg font-semibold text-navy">{t("detailPriceStatsHeading")}</h3>
        <span className="text-sm font-semibold tabular-nums text-muted">{dateSpan(model)}</span>
      </div>
      <table className="block w-full text-sm tabular-nums text-navy lg:table" aria-label={t("detailPriceStatsHeading")}>
        <thead className="sr-only bg-slate-50 text-right text-xs text-muted lg:not-sr-only lg:table-header-group">
          <tr>{headings.map((heading) => (
            <th key={heading} scope="col" className="px-4 py-3 first:text-left">{t(heading)}</th>
          ))}</tr>
        </thead>
        <tbody className="grid gap-3 sm:grid-cols-2 lg:table-row-group">
          {visibleSellerStats(model).map((row) => <StatsRow key={row.id} row={row} {...labels} />)}
        </tbody>
      </table>
    </div>
  );
};
