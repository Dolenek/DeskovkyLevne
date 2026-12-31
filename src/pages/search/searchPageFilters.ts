import type { CatalogSelection } from "../../routing/catalogState";
import type { FilterOptionsResponse } from "../../services/api/types";
import type { ActiveFilterChip } from "../../types/filters";
import type { Translator } from "../../types/i18n";
import { translateFilterOptionLabel } from "../../utils/filterLabels";
import type { NormalizedPriceRange } from "./searchPriceRange";

export const buildActiveFilterChips = (
  { min, max }: NormalizedPriceRange,
  options: FilterOptionsResponse,
  t: Translator,
  selection: CatalogSelection,
): ActiveFilterChip[] => {
  const chips: ActiveFilterChip[] = [];
  const append = (prefix: string, group: keyof FilterOptionsResponse, values: string[]) => {
    for (const value of values) {
      const fallback = options[group].find((option) => option.value === value)?.label ?? value;
      chips.push({
        key: `${prefix}-${value}`,
        label: translateFilterOptionLabel(group, value, fallback, t),
      });
    }
  };

  if (min !== null || max !== null) {
    chips.push({ key: "price", label: `${min ?? t("priceChipAny")} - ${max ?? t("priceChipAny")} Kč` });
  }
  if (selection.availabilityFilter !== "all") {
    append("availability", "availability", [selection.availabilityFilter]);
  }
  append("category", "categories", selection.categoryFilters);
  append("players", "player_ranges", selection.playerRangeFilters);
  append("playtime", "playtime_ranges", selection.playtimeRangeFilters);
  append("age", "age_ratings", selection.ageRatingFilters);
  if (selection.priceMovementFilter) {
    append("movement", "price_movement", [selection.priceMovementFilter]);
  }
  return chips;
};
