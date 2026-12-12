import { useCallback, useEffect, useMemo, useState } from "react";
import type {
  AgeRatingFilter,
  AvailabilityFilter,
  CategoryFilter,
  PlayerRangeFilter,
  PlaytimeRangeFilter,
  PriceMovementFilter,
} from "../types/filters";
import { fetchCatalogPriceRange } from "../services/api/catalogApi";

interface UseCatalogPriceBoundsResult {
  bounds: { min: number; max: number } | null;
  loading: boolean;
  error: string | null;
  reload: () => void;
}

export const useCatalogPriceBounds = (
  availabilityFilter: AvailabilityFilter,
  categoryFilters: CategoryFilter[],
  playerRangeFilters: PlayerRangeFilter[],
  playtimeRangeFilters: PlaytimeRangeFilter[],
  ageRatingFilters: AgeRatingFilter[],
  priceMovementFilter: PriceMovementFilter | null
): UseCatalogPriceBoundsResult => {
  const normalizedCategories = useMemo(
    () => [...categoryFilters].sort(),
    [categoryFilters]
  );
  const normalizedPlayers = useMemo(() => [...playerRangeFilters].sort(), [playerRangeFilters]);
  const normalizedPlaytimes = useMemo(() => [...playtimeRangeFilters].sort(), [playtimeRangeFilters]);
  const normalizedAges = useMemo(() => [...ageRatingFilters].sort(), [ageRatingFilters]);
  const [rawBounds, setRawBounds] = useState<{ min: number | null; max: number | null }>({
    min: null,
    max: null,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    const load = async () => {
      try {
        const row = await fetchCatalogPriceRange(
          {
            availability: availabilityFilter,
            categories: normalizedCategories,
            playerRanges: normalizedPlayers,
            playtimeRanges: normalizedPlaytimes,
            ageRatings: normalizedAges,
            priceMovement: priceMovementFilter,
          },
          controller.signal
        );
        setRawBounds({ min: row.min_price, max: row.max_price });
        setError(null);
      } catch (err) {
        if (controller.signal.aborted) {
          return;
        }
        setError(err instanceof Error ? err.message : "Unknown error");
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    };
    void load();
    return () => controller.abort();
  }, [
    availabilityFilter,
    normalizedCategories,
    normalizedPlayers,
    normalizedPlaytimes,
    normalizedAges,
    priceMovementFilter,
    reloadToken,
  ]);

  const bounds = useMemo(() => {
    if (rawBounds.min === null || rawBounds.max === null) {
      return null;
    }
    const min = Math.floor(rawBounds.min);
    return { min, max: Math.ceil(rawBounds.max) };
  }, [rawBounds.max, rawBounds.min]);

  const reload = useCallback(() => {
    setReloadToken((token) => token + 1);
  }, []);

  return { bounds: error || loading ? null : bounds, loading, error, reload };
};
