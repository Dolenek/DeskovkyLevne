import { useCallback } from "react";
import type { CatalogSelection } from "../routing/catalogState";
import { fetchCatalogPriceRange } from "../services/api/catalogApi";
import { useAsyncResource } from "./useAsyncResource";

export const useCatalogPriceBounds = ({
  availabilityFilter, categoryFilters, playerRangeFilters,
  playtimeRangeFilters, ageRatingFilters, priceMovementFilter,
}: CatalogSelection) => {
  const loadBounds = useCallback(async (signal: AbortSignal) => {
    const { min_price, max_price } = await fetchCatalogPriceRange({
      availability: availabilityFilter,
      categories: [...categoryFilters].sort(),
      playerRanges: [...playerRangeFilters].sort(),
      playtimeRanges: [...playtimeRangeFilters].sort(),
      ageRatings: [...ageRatingFilters].sort(),
      priceMovement: priceMovementFilter,
    }, signal);
    if (min_price === null || max_price === null) return null;
    return { min: Math.floor(min_price), max: Math.ceil(max_price) };
  }, [
    availabilityFilter, categoryFilters, playerRangeFilters,
    playtimeRangeFilters, ageRatingFilters, priceMovementFilter,
  ]);

  return useAsyncResource(loadBounds, null).value;
};
