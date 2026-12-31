import { useEffect, useReducer } from "react";
import { useCatalogRequests } from "../../hooks/useCatalogRequests";
import { useFilterOptions } from "../../hooks/useFilterOptions";
import {
  buildCatalogStatePath,
  readCatalogSelection,
  type CatalogSelection,
} from "../../routing/catalogState";
import type { Translator } from "../../types/i18n";
import { catalogSelectionReducer, type MultiSelectKey } from "./catalogSelectionReducer";
import { buildActiveFilterChips } from "./searchPageFilters";
import { buildNormalizedPriceRange } from "./searchPriceRange";

export const useSearchPageState = (query: string, t: Translator) => {
  const [selection, dispatch] = useReducer(
    catalogSelectionReducer, window.location.search, readCatalogSelection,
  );
  const options = useFilterOptions();
  const priceRange = buildNormalizedPriceRange(selection.priceFilter.min, selection.priceFilter.max);
  const { results, priceBounds } = useCatalogRequests(query, selection, priceRange);
  const chips = buildActiveFilterChips(priceRange, options, t, selection);

  useEffect(() => {
    window.history.replaceState(window.history.state, "", buildCatalogStatePath(query, selection));
  }, [query, selection]);

  const update = (changes: Partial<CatalogSelection>) => dispatch({ type: "set", changes });
  const filters = {
    selection, options, priceRange, priceBounds, chips,
    update,
    toggle: (key: MultiSelectKey, value: string) => dispatch({ type: "toggle", key, value }),
    setPage: (pricePage: number) => update({ pricePage }),
    reset: () => dispatch({ type: "reset" }),
    remove: (key: string) => dispatch({ type: "remove", key }),
  };
  return { filters, results };
};

export type CatalogFilters = ReturnType<typeof useSearchPageState>["filters"];
export type CatalogResults = ReturnType<typeof useSearchPageState>["results"];
