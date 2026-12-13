import { useState } from "react";
import { useFilteredCatalogIndex } from "../../hooks/useFilteredCatalogIndex";
import type { Translator } from "../../types/i18n";
import { CATALOG_PAGE_SIZE } from "../../routing/catalogState";
import { useCatalogSelection } from "./useCatalogSelection";

const useCatalogResults = (query: string, selection: ReturnType<typeof useCatalogSelection>) => {
  const result = useFilteredCatalogIndex({
    ...selection,
    query,
    page: selection.pricePage,
    pageSize: CATALOG_PAGE_SIZE,
  });
  return {
    filteredSeries: result.series,
    filteredTotal: result.total,
    filteredLoading: result.loading,
    filteredError: result.error,
    reloadFiltered: result.reload,
  };
};

export const useSearchPageState = (t: Translator, query: string) => {
  const selection = useCatalogSelection(query, t);
  const results = useCatalogResults(query, selection);
  const [filtersOpen, setFiltersOpen] = useState(false);
  return { ...selection, ...results, filtersOpen, setFiltersOpen };
};
