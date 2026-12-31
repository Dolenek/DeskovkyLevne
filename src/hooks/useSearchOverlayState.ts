import { useMemo, useState } from "react";
import { useCatalogSearch } from "./useCatalogSearch";
import { useDebouncedValue } from "./useDebouncedValue";
import { uniqueSeriesBySlug } from "../utils/series";
import type { ProductSearchResult } from "../types/product";

interface UseSearchOverlayStateResult {
  searchValue: string;
  setSearchValue: (value: string) => void;
  setSearchActive: (value: boolean) => void;
  suggestionsActive: boolean;
  overlayVisible: boolean;
  overlayResults: ProductSearchResult[];
  loading: boolean;
  error: string | null;
  reload: () => void;
  debouncedQuery: string;
}

export const useSearchOverlayState = (
  candidateLimit: number, initialQuery = ""
): UseSearchOverlayStateResult => {
  const [searchValue, setSearchValue] = useState(initialQuery);
  const [searchActive, setSearchActive] = useState(false);
  const query = searchValue.trim();
  const debouncedQuery = useDebouncedValue(query, 400);
  const suggestionsActive = searchActive && query.length >= 2;
  const overlayVisible = suggestionsActive && debouncedQuery.length >= 2;
  const waitingForInput = query !== debouncedQuery;
  const { results, loading, error, reload } = useCatalogSearch({
    query: overlayVisible && !waitingForInput ? query : "",
    availabilityFilter: "all",
    limit: candidateLimit,
  });
  const overlayResults = useMemo(
    () => uniqueSeriesBySlug(results).slice(0, candidateLimit),
    [candidateLimit, results]
  );

  return {
    searchValue,
    setSearchValue,
    setSearchActive,
    suggestionsActive,
    overlayVisible,
    overlayResults,
    loading: waitingForInput || loading,
    error,
    reload,
    debouncedQuery,
  };
};
