import { useAsyncResource } from "./useAsyncResource";
import { fetchFilterOptions } from "../services/api/catalogApi";
import type { FilterOptionsResponse } from "../services/api/types";

const STATIC_FILTER_OPTIONS: FilterOptionsResponse = {
  categories: [
    { value: "strategicka", label: "Strategická" },
    { value: "rodinna", label: "Rodinná" },
    { value: "party", label: "Párty" },
    { value: "detske", label: "Pro děti" },
    { value: "fantasy", label: "Fantasy" },
    { value: "kooperativni", label: "Kooperativní" },
    { value: "ekonomicka", label: "Ekonomická" },
  ],
  player_ranges: [
    { value: "1-2", label: "1-2" },
    { value: "2-4", label: "2-4" },
    { value: "4-plus", label: "4+" },
  ],
  playtime_ranges: [
    { value: "under-30", label: "do 30 min" },
    { value: "30-60", label: "30-60 min" },
    { value: "60-plus", label: "60+ min" },
  ],
  age_ratings: [
    { value: "6", label: "6+" },
    { value: "8", label: "8+" },
    { value: "10", label: "10+" },
    { value: "12", label: "12+" },
  ],
  availability: [
    { value: "available", label: "Skladem" },
    { value: "preorder", label: "Předobjednávka" },
  ],
  price_movement: [{ value: "decreased", label: "Ve slevě" }],
};

const loadOptions = async (signal: AbortSignal) => {
  const supplied = await fetchFilterOptions(signal);
  const options = { ...STATIC_FILTER_OPTIONS };
  for (const group of Object.keys(options) as (keyof FilterOptionsResponse)[]) {
    if (supplied[group]?.length) options[group] = supplied[group];
  }
  return options;
};

export const useFilterOptions = () => useAsyncResource(loadOptions, STATIC_FILTER_OPTIONS).value;
