import type { RefObject } from "react";
import type { ProductSearchResult } from "../../types/product";
import { formatAvailabilityLabel, getAvailabilityTone } from "../../utils/availability";
import { editionName, usefulCategories } from "../../utils/productPresentation";
import { formatPrice } from "../../utils/numberFormat";
import { SkeletonImage } from "../skeleton";

interface SearchOverlayResultsListProps {
  results: ProductSearchResult[];
  activeIndex: number;
  locale: Parameters<typeof formatPrice>[2];
  listRef: RefObject<HTMLUListElement | null>;
  onActivateIndex: (index: number) => void;
  onSelect: (series: ProductSearchResult) => void;
}

const getSeriesImage = (series: ProductSearchResult): string | null =>
  series.heroImage ?? series.galleryImages?.[0] ?? null;

const fallbackInitial = (series: ProductSearchResult) =>
  series.label?.charAt(0).toUpperCase() || series.slug.charAt(0).toUpperCase();

const resultButtonClass = (active: boolean) =>
  [
    "flex w-full flex-col gap-1 border-b px-3 py-2 text-left transition-colors",
    "sm:flex-row sm:items-center sm:justify-between",
    active
      ? "border-line bg-emerald-50"
      : "border-line bg-white hover:bg-slate-50",
  ].join(" ");

const SearchResultImage = ({ series }: { series: ProductSearchResult }) => {
  const image = getSeriesImage(series);
  if (!image) {
    return (
      <div className="flex h-16 w-16 shrink-0 items-center justify-center text-lg font-semibold text-muted">
        {fallbackInitial(series)}
      </div>
    );
  }
  return (
    <div className="relative h-16 w-16 shrink-0 overflow-hidden">
      <SkeletonImage src={image} alt={series.label} className="h-full w-full object-contain" />
    </div>
  );
};

const SearchResultLabel = ({ series, locale }: { series: ProductSearchResult; locale: SearchOverlayResultsListProps["locale"] }) => {
  const caption = [editionName(series.language, locale), usefulCategories(series.categoryTags)[0]].filter(Boolean).join(" · ");
  return (
    <div className="min-w-0">
      <p className="line-clamp-2 text-base font-semibold text-navy">{series.label}</p>
      {caption && <p className="line-clamp-1 text-sm text-muted first-letter:uppercase">{caption}</p>}
    </div>
  );
};

const SearchResultMeta = ({
  series,
  locale,
}: {
  series: ProductSearchResult;
  locale: Parameters<typeof formatPrice>[2];
}) => (
  <div className="flex shrink-0 items-center justify-end gap-3 sm:min-w-[240px]">
    {series.availabilityLabel ? (
      <span className={`max-w-40 truncate text-xs font-medium ${
        getAvailabilityTone(series.availabilityLabel) === "available"
          ? "text-emerald-700" : "text-muted"
      }`}>
        {formatAvailabilityLabel(series.availabilityLabel, locale)}
      </span>
    ) : null}
    <span className="whitespace-nowrap text-lg font-semibold text-primary">
      {(series.sellerCount ?? 0) > 1 && series.latestPrice != null ? (locale === "cs" ? "od " : "from ") : ""}
      {formatPrice(series.latestPrice, series.currency ?? undefined, locale) ?? "--"}
    </span>
  </div>
);

const SearchResultRow = ({
  series,
  active,
  locale,
  onActivate,
  onSelect,
}: {
  series: ProductSearchResult;
  active: boolean;
  locale: Parameters<typeof formatPrice>[2];
  onActivate: () => void;
  onSelect: () => void;
}) => (
  <li data-search-result-row="true">
    <button
      type="button"
      onClick={onSelect}
      onMouseEnter={onActivate}
      className={resultButtonClass(active)}
      aria-current={active ? "true" : undefined}
      data-active-result={active ? "true" : undefined}
    >
      <div className="flex min-w-0 items-center gap-4">
        <SearchResultImage series={series} />
        <SearchResultLabel series={series} locale={locale} />
      </div>
      <SearchResultMeta series={series} locale={locale} />
    </button>
  </li>
);

export const SearchOverlayResultsList = ({
  results,
  activeIndex,
  locale,
  listRef,
  onActivateIndex,
  onSelect,
}: SearchOverlayResultsListProps) => (
  <ul ref={listRef}>
    {results.map((series, index) => (
      <SearchResultRow
        key={series.slug}
        series={series}
        active={index === activeIndex}
        locale={locale}
        onActivate={() => onActivateIndex(index)}
        onSelect={() => onSelect(series)}
      />
    ))}
  </ul>
);
