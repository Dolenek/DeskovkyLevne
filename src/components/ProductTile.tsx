import type { LocaleKey } from "../i18n/translations";
import type { Translator } from "../types/i18n";
import type { ProductSeries } from "../types/product";
import { buildProductDetailPath } from "../routing/routes";
import { formatAvailabilityLabel, getAvailabilityTone } from "../utils/availability";
import { formatPrice } from "../utils/numberFormat";
import { getSeriesDiscountPercent } from "../utils/priceStats";
import { gameSummary } from "../utils/productFacts";
import { editionName, usefulCategories } from "../utils/productPresentation";
import { formatSellerCount } from "../utils/sellerCount";
import { handleInAppNavigation } from "../utils/navigation";
import { SkeletonImage } from "./skeleton";

interface ProductTileProps {
  series: ProductSeries;
  locale: LocaleKey;
  t: Translator;
  onNavigate: (slug: string) => void;
}

export const ProductTile = ({ series, locale, t, onNavigate }: ProductTileProps) => {
  const language = editionName(series.language, locale);
  const facts = gameSummary(series.supplementaryParameters, locale);
  const caption = [language, facts].filter(Boolean).join(" · ") || usefulCategories(series.categoryTags)[0];
  return (
    <a href={buildProductDetailPath(series.slug)}
      onClick={event => handleInAppNavigation(event, () => onNavigate(series.slug))}
      className="group flex h-full min-w-0 flex-col rounded-lg border border-line bg-white p-3 transition-colors hover:border-primary/60 focus-visible:outline-primary sm:p-4">
      <TileImage series={series} locale={locale} t={t} />
      <h3 className="mt-3 line-clamp-2 break-words text-sm font-semibold leading-5 group-hover:underline sm:text-base">
        {series.label}
      </h3>
      {caption && <p className="mt-1 line-clamp-2 text-xs leading-4 text-muted first-letter:uppercase sm:text-sm">{caption}</p>}
      <TilePrice series={series} locale={locale} t={t} />
    </a>
  );
};

type TileProps = Omit<ProductTileProps, "onNavigate">;

const TileImage = ({ series, locale, t }: TileProps) => {
  const src = series.heroImage ?? series.galleryImages?.[0];
  const discount = getSeriesDiscountPercent(series);
  const useList = series.listPrice !== null && series.listPrice > (series.latestPrice ?? Infinity);
  const price = formatPrice(useList ? series.listPrice : series.previousPrice, series.currency, locale);
  const reference = t(useList ? "discountList" : "discountPrevious", { price });
  return (
    <div className="relative aspect-[4/3]">
      {src ? <SkeletonImage loading="lazy" src={src} alt="" className="absolute inset-0 size-full object-contain" /> : (
        <div className="flex h-full items-center justify-center bg-slate-50 text-4xl font-semibold text-muted">
          {series.label.charAt(0)}
        </div>
      )}
      {discount ? (
        <span title={reference} className="absolute -right-1 -top-1 whitespace-nowrap rounded bg-orange-50 px-1.5 py-1 text-xs font-bold text-orange-800">
          -{discount} %<span className="sr-only"> {reference}</span>
        </span>
      ) : null}
    </div>
  );
};

const TilePrice = ({ series, locale, t }: TileProps) => {
  const shops = series.sellerCount ?? series.sellers.length;
  const price = formatPrice(series.latestPrice, series.currency, locale);
  const available = getAvailabilityTone(series.availabilityLabel) === "available";
  return (
    <div className="mt-auto pt-3">
      <p className="break-words text-lg font-bold tabular-nums text-primary sm:text-xl">
        {series.latestPrice === null ? t("detailPriceUnavailable") : shops > 1 ? t("productTileFrom", { price }) : price}
      </p>
      <div className="mt-0.5 flex flex-wrap items-baseline gap-x-1.5 text-xs leading-5 text-muted sm:text-sm">
        <span className={available ? "text-emerald-700" : "break-words"}>
          {available ? t("availabilityInStock") : formatAvailabilityLabel(series.availabilityLabel, locale)}
        </span>
        <span className="whitespace-nowrap before:mr-1.5 before:content-['·']">{formatSellerCount(shops, locale)}</span>
      </div>
    </div>
  );
};
