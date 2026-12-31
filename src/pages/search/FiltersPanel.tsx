import type { AvailabilityFilter, PriceMovementFilter } from "../../types/filters";
import type { Translator } from "../../types/i18n";
import { translateFilterOptionLabel, type FilterOptionGroup } from "../../utils/filterLabels";
import { Icon } from "../../components/ui/Icon";
import { PriceRangeSlider } from "./PriceRangeSlider";
import type { MultiSelectKey } from "./catalogSelectionReducer";
import { toPriceFilterStrings } from "./searchPriceRange";
import type { CatalogFilters } from "./useSearchPageState";

export interface FiltersPanelProps {
  className?: string;
  showTitle?: boolean;
  filters: CatalogFilters;
  t: Translator;
}

interface OptionGroupProps extends FiltersPanelProps {
  title: string;
  group: FilterOptionGroup;
  field: MultiSelectKey;
}

const OptionGroup = ({ title, group, field, filters, t }: OptionGroupProps) => {
  const selected: string[] = filters.selection[field];
  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm font-semibold text-navy">{title}</p>
      <div className="space-y-2">
        {filters.options[group].map(({ value, label }) => (
          <label key={value} className="flex cursor-pointer items-center gap-3 text-sm text-muted">
            <input
              type="checkbox"
              checked={selected.includes(value)}
              onChange={() => filters.toggle(field, value)}
              className="h-4 w-4 rounded border-line text-primary focus:ring-primary"
            />
            {translateFilterOptionLabel(group, value, label, t)}
          </label>
        ))}
      </div>
    </div>
  );
};

const PriceFilter = ({ filters, t }: FiltersPanelProps) => {
  const { priceRange, priceBounds, selection: { priceFilter }, update } = filters;
  const setPrice = (key: "min" | "max", value: string | number) => {
    const input = typeof value === "number" ? String(Math.max(0, Math.round(value))) : value;
    update({ priceFilter: { ...priceFilter, [key]: input } });
  };
  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm font-semibold text-navy">{t("filtersPrice")}</p>
      {priceBounds && (
        <p className="text-sm font-semibold text-muted">
          {(priceRange.min ?? priceBounds.min).toLocaleString("cs-CZ")} – {(priceRange.max ?? priceBounds.max).toLocaleString("cs-CZ")} Kč
        </p>
      )}
      {priceBounds && priceBounds.max > priceBounds.min && (
        <PriceRangeSlider bounds={priceBounds} values={priceRange} onSliderChange={setPrice} />
      )}
      <div className="grid grid-cols-2 gap-2">
        {(["min", "max"] as const).map(key => (
          <input key={key} type="number" min={0} value={priceFilter[key]}
            onChange={event => setPrice(key, event.target.value)}
            onBlur={() => update({ priceFilter: toPriceFilterStrings(priceRange) })}
            aria-label={t(key === "min" ? "priceFilterMin" : "priceFilterMax")}
            placeholder={t(key === "min" ? "fromPrice" : "toPrice")}
            className="min-w-0 rounded-md border border-line bg-white px-3 py-2 text-sm text-navy outline-hidden focus:border-primary" />
        ))}
      </div>
    </div>
  );
};

const OfferFilters = ({ filters, t }: FiltersPanelProps) => {
  const { availabilityFilter, priceMovementFilter } = filters.selection;
  const toggleMovement = (movement: PriceMovementFilter) =>
    filters.update({ priceMovementFilter: priceMovementFilter === movement ? null : movement });
  return (
    <div className="mt-6 space-y-3">
      <p className="text-sm font-semibold text-navy">{t("filtersAvailability")}</p>
      {filters.options.availability.map(({ value, label }) => {
        const selected = availabilityFilter === value;
        return (
          <label key={value} className="flex cursor-pointer items-center gap-3 text-sm text-muted">
            <input type="checkbox" checked={selected}
              onChange={() => filters.update({ availabilityFilter: selected ? "all" : value as AvailabilityFilter })}
              className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
            {translateFilterOptionLabel("availability", value, label, t)}
          </label>
        );
      })}
      <label className="flex cursor-pointer items-center gap-3 text-sm text-muted">
        <input type="checkbox" checked={priceMovementFilter === "decreased"} onChange={() => toggleMovement("decreased")} className="h-4 w-4 rounded border-line text-primary focus:ring-primary" />
        {t("filtersOnSale")}
      </label>
      <label className="flex cursor-pointer items-center gap-3 text-sm text-muted">
        <input type="checkbox" checked={priceMovementFilter === "low_30d"} onChange={() => toggleMovement("low_30d")} className="h-4 w-4" />
        {t("filterLowPrice")}
      </label>
    </div>
  );
};

export const FiltersPanel = ({ className = "", showTitle = true, ...controls }: FiltersPanelProps) => {
  const { t } = controls;
  return (
    <aside className={`border-r border-line pr-5 ${className}`}>
      {showTitle ? (
        <h2 className="flex items-center gap-2 text-xl font-semibold text-navy">
          <Icon name="filter" className="h-5 w-5 text-primary" />
          {t("filtersTitle")}
        </h2>
      ) : null}
      <PriceFilter {...controls} />
      <OfferFilters {...controls} />
      <OptionGroup {...controls} title={t("filtersPlayerCount")} group="player_ranges" field="playerRangeFilters" />
      <OptionGroup {...controls} title={t("filtersPlaytime")} group="playtime_ranges" field="playtimeRangeFilters" />
      <OptionGroup {...controls} title={t("filtersAgeRating")} group="age_ratings" field="ageRatingFilters" />
      <OptionGroup {...controls} title={t("filtersCategoryTitle")} group="categories" field="categoryFilters" />
    </aside>
  );
};
