import type { CatalogSort } from "../../types/filters";
import { handleInAppNavigation } from "../../utils/navigation";
import { Icon } from "../../components/ui/Icon";
import type { Translator } from "../../types/i18n";
import type { CatalogFilters } from "./useSearchPageState";

interface CatalogToolbarProps {
  onOpenFilters: () => void;
  filters: CatalogFilters;
  t: Translator;
}

const categoryChips = [
  ["strategicka", "catalogChipStrategic"],
  ["rodinna", "catalogChipFamily"],
  ["party", "catalogChipParty"],
  ["detske", "catalogChipKids"],
  ["kooperativni", "catalogChipCooperative"],
  ["fantasy", "catalogChipFantasy"],
  ["ekonomicka", "catalogChipEconomic"],
] as const;

export const CatalogToolbar = ({ onOpenFilters, filters, t }: CatalogToolbarProps) => (
  <section className="flex min-w-0 flex-col gap-1 border-b border-line pb-2 lg:flex-row-reverse lg:items-center lg:justify-between">
    <div className="flex items-center justify-between gap-3 lg:justify-end">
      <button
        type="button"
        onClick={onOpenFilters}
        className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-line px-3 text-sm font-semibold lg:hidden"
      >
        <Icon name="filter" className="h-4 w-4" />
        {t("catalogFiltersButton", { count: filters.chips.length })}
      </button>
      <label className="flex min-w-0 items-center gap-2 text-sm font-semibold">
        <span className="hidden sm:inline">{t("catalogSort")}</span>
        <select
          aria-label={t("catalogSort")}
          value={filters.selection.sort}
          onChange={(event) => filters.update({ sort: event.target.value as CatalogSort })}
          className="min-h-11 min-w-0 rounded-md border border-line bg-white px-2"
        >
          <option value="recommended">{t("catalogSortRecommended")}</option>
          <option value="discount">{t("landingDiscounts")}</option>
          <option value="newest">{t("landingNew")}</option>
          <option value="name">{t("catalogSortName")}</option>
          <option value="price_asc">{t("catalogSortPriceAsc")}</option>
          <option value="price_desc">{t("catalogSortPriceDesc")}</option>
        </select>
      </label>
    </div>
    <CategoryChips filters={filters} t={t} />
  </section>
);

const CategoryChips = ({ filters, t }: Pick<CatalogToolbarProps, "filters" | "t">) => (
  <div className="flex flex-wrap gap-x-4 sm:gap-x-5">
    {categoryChips.map(([value, label]) => (
      <button
        key={value}
        type="button"
        aria-pressed={filters.selection.categoryFilters.includes(value)}
        onClick={() => filters.toggle("categoryFilters", value)}
        className={`min-h-9 shrink-0 border-b-2 text-sm font-semibold ${filters.selection.categoryFilters.includes(value) ? "border-primary text-primary" : "border-transparent text-navy hover:text-primary"}`}
      >
        {t(label)}
      </button>
    ))}
  </div>
);

export const CategoryLinks = ({ t, onNavigatePath }: { t: Translator; onNavigatePath: (path: string) => void }) => (
  <nav aria-label={t("filtersCategoryTitle")} className="flex flex-wrap gap-x-4 border-b border-line py-1 sm:gap-x-6">
    {categoryChips.map(([value, label]) => {
      const path = "/deskove-hry?categories=" + value;
      return <a key={value} href={path} onClick={event => handleInAppNavigation(event, () => onNavigatePath(path))}
        className="shrink-0 py-2 text-sm font-semibold hover:text-primary hover:underline">{t(label)}</a>;
    })}
  </nav>
);
