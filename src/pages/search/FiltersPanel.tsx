import type { TranslationHook } from "../../hooks/useTranslation";
import type { FilterOptionGroup } from "../../utils/filterLabels";
import { translateFilterOptionLabel } from "../../utils/filterLabels";
import type {
  AgeRatingFilter,
  AvailabilityFilter,
  CategoryFilter,
  PlayerRangeFilter,
  PlaytimeRangeFilter,
  PriceMovementFilter,
} from "../../types/filters";
import type { FilterOptionRow, FilterOptionsResponse } from "../../services/api/types";
import { Icon } from "../../components/ui/Icon";
import { PriceRangeSlider } from "./PriceRangeSlider";

interface OptionGroupProps<T extends string> {
  title: string;
  group?: FilterOptionGroup;
  options: FilterOptionRow[];
  selected: T[];
  onToggle: (value: T) => void;
  t: TranslationHook["t"];
}

const OptionGroup = <T extends string>({ title, group, options, selected, onToggle, t }: OptionGroupProps<T>) => (
  <div className="mt-6 space-y-3">
    <p className="text-sm font-semibold text-navy">{title}</p>
    <div className="space-y-2">
      {options.map((option) => {
        const value = option.value as T;
        const active = selected.includes(value);
        return (
          <label key={option.value} className="flex cursor-pointer items-center gap-3 text-sm text-muted">
            <input
              type="checkbox"
              checked={active}
              onChange={() => onToggle(value)}
              className="h-4 w-4 rounded border-line text-primary focus:ring-primary"
            />
            {group ? translateFilterOptionLabel(group, option.value, option.label, t) : option.label}
          </label>
        );
      })}
    </div>
  </div>
);

export interface FiltersPanelProps {
  className?: string;
  showTitle?: boolean;
  availabilityFilter: AvailabilityFilter;
  onAvailabilityChange: (filter: AvailabilityFilter) => void;
  priceMovementFilter: PriceMovementFilter | null;
  onSaleToggle: (movement: PriceMovementFilter) => void;
  priceFilter: { min: string; max: string };
  priceRangeValues: { min: number | null; max: number | null };
  priceBounds: { min: number; max: number } | null;
  onPriceFilterChange: (key: "min" | "max", value: string) => void;
  onPriceFilterBlur: () => void;
  onSliderChange: (key: "min" | "max", value: number) => void;
  filterOptions: FilterOptionsResponse;
  selectedCategories: CategoryFilter[];
  selectedPlayerRanges: PlayerRangeFilter[];
  selectedPlaytimeRanges: PlaytimeRangeFilter[];
  selectedAgeRatings: AgeRatingFilter[];
  onCategoryToggle: (category: CategoryFilter) => void;
  onPlayerRangeToggle: (range: PlayerRangeFilter) => void;
  onPlaytimeRangeToggle: (range: PlaytimeRangeFilter) => void;
  onAgeRatingToggle: (age: AgeRatingFilter) => void;
  t: TranslationHook["t"];
}

const PriceFilter = ({ priceFilter, priceRangeValues, priceBounds, onSliderChange,
  onPriceFilterChange, onPriceFilterBlur, t }: FiltersPanelProps) => (
  <div className="mt-6 space-y-3">
    <p className="text-sm font-semibold text-navy">{t("filtersPrice")}</p>
    {priceBounds && (
      <p className="text-sm font-semibold text-muted">
        {(priceRangeValues.min ?? priceBounds.min).toLocaleString("cs-CZ")} – {(priceRangeValues.max ?? priceBounds.max).toLocaleString("cs-CZ")} Kč
      </p>
    )}
    {priceBounds && priceBounds.max > priceBounds.min && (
      <PriceRangeSlider bounds={priceBounds} values={priceRangeValues} onSliderChange={onSliderChange} />
    )}
    <div className="grid grid-cols-2 gap-2">
      {(["min", "max"] as const).map(key => (
        <input key={key} type="number" min={0} value={priceFilter[key]}
          onChange={event => onPriceFilterChange(key, event.target.value)} onBlur={onPriceFilterBlur}
          aria-label={t(key === "min" ? "priceFilterMin" : "priceFilterMax")}
          placeholder={t(key === "min" ? "fromPrice" : "toPrice")}
          className="min-w-0 rounded-md border border-line bg-white px-3 py-2 text-sm text-navy outline-hidden focus:border-primary" />
      ))}
    </div>
  </div>
);

const OfferFilters = ({ availabilityFilter, onAvailabilityChange, filterOptions,
  priceMovementFilter, onSaleToggle, t }: FiltersPanelProps) => (
  <div className="mt-6 space-y-3">
    <p className="text-sm font-semibold text-navy">{t("filtersAvailability")}</p>
    {filterOptions.availability.map((option) => {
      const value = option.value as AvailabilityFilter;
      return (
        <label key={option.value} className="flex cursor-pointer items-center gap-3 text-sm text-muted">
          <input type="checkbox" checked={availabilityFilter === value} onChange={() => onAvailabilityChange(availabilityFilter === value ? "all" : value)} className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
          {translateFilterOptionLabel("availability", option.value, option.label, t)}
        </label>
      );
    })}
    <label className="flex cursor-pointer items-center gap-3 text-sm text-muted">
      <input type="checkbox" checked={priceMovementFilter === "decreased"} onChange={() => onSaleToggle("decreased")} className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
      {t("filtersOnSale")}
    </label>
    <label className="flex cursor-pointer items-center gap-3 text-sm text-muted">
      <input type="checkbox" checked={priceMovementFilter === "low_30d"} onChange={() => onSaleToggle("low_30d")} className="h-4 w-4" />
      {t("filterLowPrice")}
    </label>
  </div>
);

export const FiltersPanel = (props: FiltersPanelProps) => {
  const { className = "", showTitle = true, t, filterOptions, selectedPlayerRanges, selectedPlaytimeRanges,
    selectedAgeRatings, selectedCategories, onPlayerRangeToggle, onPlaytimeRangeToggle,
    onAgeRatingToggle, onCategoryToggle } = props;
  return (
    <aside className={`border-r border-line pr-5 ${className}`}>
      {showTitle ? (
        <h2 className="flex items-center gap-2 text-xl font-semibold text-navy">
          <Icon name="filter" className="h-5 w-5 text-primary" />
          {t("filtersTitle")}
        </h2>
      ) : null}
      <PriceFilter {...props} />
      <OfferFilters {...props} />
      <OptionGroup title={t("filtersPlayerCount")} options={filterOptions.player_ranges} selected={selectedPlayerRanges} onToggle={onPlayerRangeToggle} t={t} />
      <OptionGroup title={t("filtersPlaytime")} group="playtime_ranges" options={filterOptions.playtime_ranges} selected={selectedPlaytimeRanges} onToggle={onPlaytimeRangeToggle} t={t} />
      <OptionGroup title={t("filtersAgeRating")} options={filterOptions.age_ratings} selected={selectedAgeRatings} onToggle={onAgeRatingToggle} t={t} />
      <OptionGroup title={t("filtersCategoryTitle")} group="categories" options={filterOptions.categories} selected={selectedCategories} onToggle={onCategoryToggle} t={t} />
    </aside>
  );
};
