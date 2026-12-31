import { useCallback, useMemo, useState } from "react";
import { Seo } from "../components/Seo";
import { SearchHeader } from "../components/SearchHeader";
import { AppFooter } from "../components/ui/AppFooter";
import { useTranslation } from "../hooks/useTranslation";
import { handleInAppNavigation } from "../utils/navigation";
import { CATALOG_SEO_COPY, buildCatalogStructuredData } from "../utils/seoContent";
import { CatalogToolbar } from "./search/CatalogToolbar";
import { FilteredProductsSection } from "./search/FilteredProductsSection";
import { FiltersPanel } from "./search/FiltersPanel";
import { MobileFiltersDrawer } from "./search/MobileFiltersDrawer";
import { useSearchPageState } from "./search/useSearchPageState";

interface SearchPageProps {
  query: string;
  onProductNavigate: (productSlug: string) => void;
  onNavigatePath: (path: string) => void;
  activePath: string;
}

const Catalog = ({ query, onProductNavigate }: Pick<SearchPageProps, "query" | "onProductNavigate">) => {
  const { t } = useTranslation();
  const { filters, results } = useSearchPageState(query, t);
  const [open, setOpen] = useState(false);
  const closeFilters = useCallback(() => setOpen(false), []);
  return (
    <>
      <MobileFiltersDrawer
        open={open} onClose={closeFilters} filters={filters} t={t}
        resultCount={results.total} loading={results.loading}
      />
      <main className="px-4 pb-12 pt-3 sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-4">
          {query ? (
            <h1 className="break-words text-2xl font-semibold">{t("searchResultsFor", { term: query })}</h1>
          ) : null}
          <CatalogToolbar filters={filters} t={t} onOpenFilters={() => setOpen(true)} />
          <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[236px_minmax(0,1fr)]">
            <div className="hidden lg:block lg:self-start">
              <FiltersPanel filters={filters} t={t} className="lg:flex lg:flex-col" />
            </div>
            <FilteredProductsSection
              query={query} filters={filters} results={results} onProductNavigate={onProductNavigate}
            />
          </div>
        </div>
      </main>
    </>
  );
};

const focusResults = () => {
  const results = document.getElementById("catalog-results");
  results?.focus({ preventScroll: true });
  results?.scrollIntoView({ block: "start" });
};

const SearchPage = ({ query, onProductNavigate, onNavigatePath, activePath }: SearchPageProps) => {
  const { locale, t } = useTranslation();
  const structuredData = useMemo(() => buildCatalogStructuredData(locale), [locale]);
  return (
    <div className="min-h-screen bg-background text-navy">
      <Seo {...CATALOG_SEO_COPY[locale]} path="/deskove-hry" locale={locale} structuredData={structuredData} />
      <a href="#catalog-results" onClick={event => handleInAppNavigation(event, focusResults)}
        className="fixed left-4 top-3 z-[60] -translate-y-[200%] rounded-lg bg-navy px-4 py-3 font-semibold text-white focus:translate-y-0">
        {t("catalogSkipToResults")}
      </a>
      <SearchHeader query={query} activePath={activePath} onNavigateHome={() => onNavigatePath("/")}
        onNavigatePath={onNavigatePath} onNavigateToProduct={onProductNavigate} />
      <Catalog query={query} onProductNavigate={onProductNavigate} />
      <AppFooter />
    </div>
  );
};

export default SearchPage;
