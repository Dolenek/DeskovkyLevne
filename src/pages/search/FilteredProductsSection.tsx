import { useEffect, useRef } from "react";
import { EmptyState, ErrorState } from "../../components/AsyncStates";
import { ProductTile } from "../../components/ProductTile";
import { CatalogSkeleton } from "../../components/skeleton";
import { useTranslation } from "../../hooks/useTranslation";
import type { CatalogFilters, CatalogResults } from "./useSearchPageState";
import { CatalogPagination } from "./CatalogPagination";
import { ActiveFilters } from "./ActiveFilters";
import { CATALOG_PAGE_SIZE } from "../../routing/catalogState";

interface FilteredProductsSectionProps {
  query: string;
  filters: CatalogFilters;
  results: CatalogResults;
  onProductNavigate: (slug: string) => void;
}

const ProductGrid = ({ results, query, onProductNavigate }: FilteredProductsSectionProps) => {
  const { t, locale } = useTranslation();
  const { loading, error, reload, total, series } = results;
  if (loading) return <CatalogSkeleton itemCount={CATALOG_PAGE_SIZE} />;
  if (error) return <ErrorState message={t("errorTitle")} retryLabel={t("retry")} onRetry={reload} />;
  if (total === 0)
    return <EmptyState message={query ? t("searchNoResults", { term: query }) : t("filteredResultsEmpty")} />;
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
      {series.map((entry) => (
        <ProductTile
          key={entry.slug}
          series={entry}
          locale={locale}
          t={t}
          onNavigate={() => onProductNavigate(entry.slug)}
        />
      ))}
    </div>
  );
};

export const FilteredProductsSection = (props: FilteredProductsSectionProps) => {
  const { t, locale } = useTranslation();
  const { total, loading, error } = props.results;
  const { chips, remove, reset, selection: { pricePage } } = props.filters;
  const Heading = props.query ? "h2" : "h1";
  const count = Math.max(1, Math.ceil(total / CATALOG_PAGE_SIZE));
  const { sectionRef, changePage } = useCatalogPaginationScroll(props, count);
  return (
    <section
      id="catalog-results"
      tabIndex={-1}
      aria-label={t("searchResultsTitle")}
      ref={sectionRef}
      aria-busy={loading}
      className="flex scroll-mt-36 flex-col gap-4 outline-offset-4 focus-visible:outline-primary lg:scroll-mt-24"
    >
      <ActiveFilters chips={chips} onRemove={remove} onReset={reset} t={t} />
      {!loading && !error ? (
        <Heading aria-live="polite" className="text-xl font-semibold">
          {t(props.query ? "catalogMatches" : "catalogTitle", {
            total: total.toLocaleString(locale === "cs" ? "cs-CZ" : "en-US"),
          })}
        </Heading>
      ) : null}
      <ProductGrid {...props} />
      {!loading && !error ? (
        <CatalogPagination page={pricePage} count={count} onChange={changePage} t={t} />
      ) : null}
    </section>
  );
};

const useCatalogPaginationScroll = (
  { results, filters }: FilteredProductsSectionProps,
  count: number,
) => {
  const { loading, error } = results;
  const { selection: { pricePage: page }, setPage } = filters;
  const sectionRef = useRef<HTMLElement>(null);
  const shouldScroll = useRef(false);
  useEffect(() => {
    if (!loading && !error && page > count) setPage(count);
    if (!loading && shouldScroll.current) {
      sectionRef.current?.scrollIntoView({ block: "start" });
      shouldScroll.current = false;
    }
  }, [loading, error, page, count, setPage]);
  const changePage = (next: number) => {
    shouldScroll.current = true;
    setPage(next);
  };
  return { sectionRef, changePage };
};
