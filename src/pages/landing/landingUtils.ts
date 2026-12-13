import { useAsyncResource } from "../../hooks/useAsyncResource";
import { fetchFilteredCatalogIndex } from "../../services/api/catalogApi";
import { buildCatalogStatePath, readCatalogSelection } from "../../routing/catalogState";
import { buildSeriesFromCatalogIndexRow } from "../../utils/catalogTransforms";
import type { ProductSeries } from "../../types/product";
import type { CatalogSort, PriceMovementFilter } from "../../types/filters";
import type { TranslationKey } from "../../i18n/translations";

const collection = (title: TranslationKey, hint: TranslationKey, sort: CatalogSort,
  priceMovement: PriceMovementFilter | null = null) => ({
  title, hint,
  path: buildCatalogStatePath("", {
    ...readCatalogSelection(""), availabilityFilter: "available", sort, priceMovementFilter: priceMovement,
  }),
  load: async (signal: AbortSignal) => {
    const { rows } = await fetchFilteredCatalogIndex(0, 5, {
      availability: "available", sort, priceMovement,
    }, signal);
    return rows.map(buildSeriesFromCatalogIndexRow);
  },
});

const discounts = collection("landingDiscounts", "landingDiscountHint", "discount", "decreased");
const lows = collection("landingLow", "landingLowHint", "recommended", "low_30d");
const additions = collection("landingNew", "landingNewHint", "newest");
const empty: ProductSeries[] = [];

export const useCollections = () => [
  { ...discounts, ...useAsyncResource(discounts.load, empty) },
  { ...lows, ...useAsyncResource(lows.load, empty) },
  { ...additions, ...useAsyncResource(additions.load, empty) },
];

export type CollectionState = ReturnType<typeof useCollections>[number];
