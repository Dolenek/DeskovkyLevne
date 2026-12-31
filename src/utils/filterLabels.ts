import type { TranslationKey } from "../i18n/translations";
import type { Translator } from "../types/i18n";
import type { FilterOptionsResponse } from "../services/api/types";

export type FilterOptionGroup = keyof FilterOptionsResponse;

const FILTER_OPTION_KEYS: Partial<Record<FilterOptionGroup, Record<string, TranslationKey>>> = {
  categories: {
    party: "catalogChipParty",
    detske: "catalogChipKids",
    strategicka: "filterCategoryStrategic",
    rodinna: "filterCategoryFamily",
    fantasy: "filterCategoryFantasy",
    kooperativni: "filterCategoryCooperative",
    ekonomicka: "filterCategoryEconomic",
  },
  availability: {
    available: "availabilityInStock",
    preorder: "availabilityPreorder",
  },
  price_movement: {
    low_30d: "filterLowPrice",
    decreased: "filtersOnSale",
  },
  playtime_ranges: {
    "under-30": "filterPlaytimeUnder30",
    "30-60": "filterPlaytime30To60",
    "60-plus": "filterPlaytime60Plus",
  },
};

export const translateFilterOptionLabel = (
  group: FilterOptionGroup,
  value: string,
  fallback: string,
  t: Translator
) => {
  const key = FILTER_OPTION_KEYS[group]?.[value];
  return key ? t(key) : fallback;
};
