import { formatSellerCount } from "../utils/sellerCount";
import type { LocaleKey } from "../i18n/translations";
import type { Translator } from "../types/i18n";
import type { ProductSeries } from "../types/product";
import { formatAvailabilityLabel, getAvailabilityTone } from "../utils/availability";
import { formatPrice } from "../utils/numberFormat";
import { getSeriesDiscountPercent } from "../utils/priceStats";
import { handleInAppNavigation } from "../utils/navigation";
import { SkeletonImage } from "./skeleton";

interface ProductTileProps {
  series: ProductSeries;
  locale: LocaleKey;
  t: Translator;
  onNavigate: (slug: string) => void;
}

export const ProductTile = ({ series, locale, t, onNavigate }: ProductTileProps) => {
  const href = `/deskove-hry/${encodeURIComponent(series.slug)}`;
  return (
    <a
      href={href}
      onClick={(event) => handleInAppNavigation(event, () => onNavigate(series.slug))}
      className="group flex h-full flex-col rounded-lg border border-line bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-lg"
    >
      <TileImage series={series} />
      <TileSummary series={series} locale={locale} t={t} />
    </a>
  );
};

const TileImage = ({ series }: Pick<ProductTileProps, "series">) => (
  <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-slate-50">
    {series.heroImage ? (
      <SkeletonImage
        src={series.heroImage}
        alt={series.label}
        className="h-full w-full object-contain transition duration-300 group-hover:scale-105"
      />
    ) : (
      <div className="flex h-full w-full items-center justify-center text-5xl font-extrabold text-line">
        {series.label.charAt(0)}
      </div>
    )}
  </div>
);

const TileSummary = ({ series, locale, t }: Omit<ProductTileProps, "onNavigate">) => {
  const available = getAvailabilityTone(series.availabilityLabel) === "available";
  const price = formatPrice(series.latestPrice, series.currency, locale);
  const discount = getSeriesDiscountPercent(series);
  const sellerCount = series.sellerCount ?? series.sellers.length;
  return (
    <div className="mt-4 flex flex-1 flex-col">
      <h3 className="line-clamp-2 min-h-[2.5rem] text-base font-extrabold leading-5 text-navy">
        {series.label}
      </h3>
      <p className="mt-2 truncate text-sm font-semibold text-muted">
        {series.categoryTags[0] || t("fallbackBoardGame")}
      </p>
      <p className={`mt-3 truncate text-sm font-bold ${available ? "text-primary" : "text-muted"}`}>
        {formatAvailabilityLabel(series.availabilityLabel, locale)}
      </p>
      <div className="mt-1 flex flex-wrap items-center gap-2">
        <span className="whitespace-nowrap text-xl font-extrabold tabular-nums text-primary">
          {series.latestPrice !== null && sellerCount > 1 ? t("productTileFrom", { price }) : price}
        </span>
        {discount ? (
          <span className="shrink-0 whitespace-nowrap rounded-md bg-orange-50 px-2 py-1 text-sm font-extrabold text-accent">
            -{discount} %
          </span>
        ) : null}
      </div>
      <span className="mt-1 text-sm font-semibold text-muted">
        {formatSellerCount(sellerCount, locale)}
      </span>
      <span className="mt-4 inline-flex items-center justify-center rounded-lg border border-primary px-4 py-2 text-sm font-extrabold text-primary transition group-hover:bg-primary group-hover:text-white">
        {t(sellerCount > 1 ? "productTileCompare" : "productTileDetail")}
      </span>
    </div>
  );
};
