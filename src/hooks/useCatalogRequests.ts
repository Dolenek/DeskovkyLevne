import { useCallback, useMemo } from "react";
import { CATALOG_PAGE_SIZE, type CatalogSelection } from "../routing/catalogState";
import type { NormalizedPriceRange } from "../pages/search/searchPriceRange";
import { fetchCatalogPriceRange, fetchFilteredCatalogIndex } from "../services/api/catalogApi";
import type { ProductSeries } from "../types/product";
import { buildSeriesFromCatalogIndexRow } from "../utils/catalogTransforms";
import { useAsyncResource } from "./useAsyncResource";

const EMPTY_CATALOG: { series: ProductSeries[]; total: number } = { series: [], total: 0 };

const useCatalogFacets = ({
  availabilityFilter, categoryFilters, playerRangeFilters,
  playtimeRangeFilters, ageRatingFilters, priceMovementFilter,
}: CatalogSelection) => useMemo(() => ({
  availability: availabilityFilter,
  categories: [...categoryFilters].sort(),
  playerRanges: [...playerRangeFilters].sort(),
  playtimeRanges: [...playtimeRangeFilters].sort(),
  ageRatings: [...ageRatingFilters].sort(),
  priceMovement: priceMovementFilter,
}), [
  availabilityFilter, categoryFilters, playerRangeFilters,
  playtimeRangeFilters, ageRatingFilters, priceMovementFilter,
]);

export const useCatalogRequests = (
  query: string, selection: CatalogSelection, { min, max }: NormalizedPriceRange,
) => {
  const facets = useCatalogFacets(selection);
  const { pricePage, sort } = selection;
  const loadBounds = useCallback(async (signal: AbortSignal) => {
    const { min_price, max_price } = await fetchCatalogPriceRange(facets, signal);
    if (min_price === null || max_price === null) return null;
    return { min: Math.floor(min_price), max: Math.ceil(max_price) };
  }, [facets]);
  const loadPage = useCallback(async (signal: AbortSignal) => {
    const offset = (pricePage - 1) * CATALOG_PAGE_SIZE;
    const { rows, total } = await fetchFilteredCatalogIndex(offset, CATALOG_PAGE_SIZE, {
      ...facets, query, sort, minPrice: min, maxPrice: max,
    }, signal);
    return { series: rows.map(buildSeriesFromCatalogIndexRow), total };
  }, [facets, query, sort, min, max, pricePage]);

  const priceBounds = useAsyncResource(loadBounds, null).value;
  const { value, loading, error, reload } = useAsyncResource(loadPage, EMPTY_CATALOG);
  return { priceBounds, results: { ...value, loading, error, reload } };
};
