import { useCallback, useMemo } from "react";
import { Seo } from "../components/Seo";
import { useTranslation } from "../hooks/useTranslation";
import { FiltersPanel } from "./search/FiltersPanel";
import { MobileFiltersDrawer } from "./search/MobileFiltersDrawer";
import { FilteredProductsSection } from "./search/FilteredProductsSection";
import { CATALOG_SEO_COPY, buildCatalogStructuredData } from "../utils/seoContent";
import { AppFooter } from "../components/ui/AppFooter";
import { CatalogToolbar } from "./search/CatalogToolbar";
import { useSearchPageState } from "./search/useSearchPageState";

import { SearchHeader } from "../components/SearchHeader";

interface SearchPageProps {
  query: string;
  onProductNavigate: (productSlug: string) => void;
  onNavigatePath: (path: string) => void;
  activePath: string;
}


type CatalogProps = SearchPageProps & { state: ReturnType<typeof useSearchPageState> };

const filterProps = (state: ReturnType<typeof useSearchPageState>) => ({
  availabilityFilter: state.availabilityFilter,
  onAvailabilityChange: state.setAvailabilityFilter,
  priceMovementFilter: state.priceMovementFilter,
  onSaleToggle: state.handleSaleToggle,
  priceFilter: state.priceFilter,
  priceRangeValues: state.priceRange,
  priceBounds: state.priceBounds,
  onPriceFilterChange: state.handlePriceFilterChange,
  onPriceFilterBlur: state.handlePriceFilterBlur,
  onSliderChange: state.handleSliderChange,
  filterOptions: state.filterOptions,
  selectedCategories: state.categoryFilters,
  selectedPlayerRanges: state.playerRangeFilters,
  selectedPlaytimeRanges: state.playtimeRangeFilters,
  selectedAgeRatings: state.ageRatingFilters,
  onCategoryToggle: state.handleCategoryToggle,
  onPlayerRangeToggle: state.handlePlayerRangeToggle,
  onPlaytimeRangeToggle: state.handlePlaytimeRangeToggle,
  onAgeRatingToggle: state.handleAgeRatingToggle,
});

const CatalogGrid = ({ state, query, onProductNavigate }: CatalogProps) => {
  const { t, locale } = useTranslation();
  return (
    <FilteredProductsSection
      query={query}
      series={state.filteredSeries}
      total={state.filteredTotal}
      loading={state.filteredLoading}
      error={state.filteredError}
      reload={state.reloadFiltered}
      locale={locale}
      t={t}
      activeFilterChips={state.activeFilterChips}
      page={state.pricePage}
      onResetFilters={state.resetFilters}
      onRemoveFilter={state.removeFilter}
      onPageChange={state.setPricePage}
      onNavigateToSeries={(series) => onProductNavigate(series.slug)}
    />
  );
};

const CatalogLayout = (props: CatalogProps) => {
  const { query, state } = props;
  const { t } = useTranslation();
  return (
    <main className="px-4 pb-12 pt-3 sm:px-6 lg:px-10">
      <div className="mx-auto flex max-w-7xl flex-col gap-4">
        {query ? (
          <h1 className="break-words text-2xl font-semibold">{t("searchResultsFor", { term: query })}</h1>
        ) : null}
        <CatalogToolbar
          onOpenFilters={() => state.setFiltersOpen(true)}
          categoryFilters={state.categoryFilters}
          activeFilterCount={state.activeFilterCount}
          sort={state.sort}
          onSortChange={state.setSort}
          t={t}
          onCategoryToggle={state.handleCategoryToggle}
        />
        <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[236px_minmax(0,1fr)]">
          <div className="hidden lg:block lg:self-start">
            <FiltersPanel
              className="lg:flex lg:flex-col"
              {...filterProps(state)}
              t={t}
            />
          </div>
          <CatalogGrid {...props} />
        </div>
      </div>
    </main>
  );
};

const SearchPage = (props: SearchPageProps) => {
  const { query, onProductNavigate, onNavigatePath, activePath } = props;
  const { t, locale } = useTranslation();
  const state = useSearchPageState(t, query);
  const { setFiltersOpen } = state;
  const closeFilters = useCallback(() => setFiltersOpen(false), [setFiltersOpen]);
  const structuredData = useMemo(() => buildCatalogStructuredData(locale), [locale]);
  return (
    <div className="min-h-screen bg-background text-navy">
      <Seo {...CATALOG_SEO_COPY[locale]} path="/deskove-hry" locale={locale} structuredData={structuredData} />
      <SearchHeader query={query} activePath={activePath} onNavigateHome={() => onNavigatePath("/")}
        onNavigatePath={onNavigatePath} onNavigateToProduct={onProductNavigate} />
      <MobileFiltersDrawer
        open={state.filtersOpen}
        closeLabel={t("filtersClose")}
        onClose={closeFilters}
        resultCount={state.filteredTotal}
        loading={state.filteredLoading}
        {...filterProps(state)}
        t={t}
      />
      <CatalogLayout {...props} state={state} />
      <AppFooter />
    </div>
  );
};

export default SearchPage;
