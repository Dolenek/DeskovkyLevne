import { Search } from "lucide-react";
import { MobileLocaleSwitcher } from "./MobileLocaleSwitcher";
import type { RefObject } from "react";
import { SearchForm } from "./SearchForm";
import { LocaleSwitcher } from "./LocaleSwitcher";
import type { Translator } from "../types/i18n";
import { BrandLogo } from "./ui/BrandLogo";
import { handleInAppNavigation } from "../utils/navigation";

interface AppHeaderProps {
  searchValue: string;
  onSearchChange: (value: string) => void;
  onSearchSubmit: () => void;
  onSearchFocus?: () => void;
  searchInputRef: RefObject<HTMLInputElement | null>;
  onLogoClick?: () => void;
  onNavigatePath?: (path: string) => void;
  activePath?: string;
  t: Translator;
}

const ClearSearch = ({ searchInputRef, onSearchChange, t }: AppHeaderProps) => (
  <button
    type="button"
    onClick={() => {
      searchInputRef.current?.focus();
      onSearchChange("");
    }}
    aria-label={t("clearSearch")}
    className="mr-2 flex h-7 w-7 items-center justify-center rounded-md text-muted transition hover:bg-slate-100 hover:text-navy"
  >
    ×
  </button>
);

const HeaderSearch = (props: AppHeaderProps) => {
  const { searchValue, onSearchChange, onSearchSubmit, onSearchFocus, searchInputRef, t } = props;
  return (
    <SearchForm
      onSearchSubmit={onSearchSubmit}
      className="flex items-center gap-3 lg:justify-self-center lg:w-full"
    >
      <div className="flex min-w-0 flex-1 items-center rounded-lg border border-line bg-white shadow-sm transition focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/15">
        <input
          maxLength={120}
          aria-label={t("searchLabel")}
          ref={searchInputRef}
          value={searchValue}
          onChange={(event) => onSearchChange(event.target.value)}
          onFocus={onSearchFocus}
          placeholder={t("searchPlaceholder")}
          className="min-w-0 flex-1 bg-transparent px-3 py-2.5 text-base text-navy outline-hidden sm:text-sm placeholder:text-muted"
        />
        {searchValue && <ClearSearch {...props} />}
      </div>
      <button
        type="submit"
        className="flex h-11 w-12 items-center justify-center rounded-lg bg-primary text-white shadow-sm transition hover:bg-emerald-700"
        aria-label={t("searchButton")}
      >
        <Search className="h-5 w-5 shrink-0" aria-hidden="true" />
      </button>
    </SearchForm>
  );
};

const HeaderNavigation = ({ onLogoClick, onNavigatePath, activePath, t }: AppHeaderProps) => {
  const path = "/deskove-hry";
  const active = activePath?.startsWith(path);
  return (
    <div className="flex items-center justify-between gap-2 sm:justify-start">
      <button type="button" onClick={onLogoClick} className="rounded-md focus-visible:ring-2 focus-visible:ring-primary">
        <BrandLogo compact />
      </button>
      <nav className="text-sm font-semibold sm:ml-6">
        <a href={path} onClick={event => onNavigatePath && handleInAppNavigation(event, () => onNavigatePath(path))}
          className={active ? "border-b-2 border-primary py-2 text-primary" : "py-2 hover:text-primary"}>
          {t("navCatalog")}
        </a>
      </nav>
      <div className="sm:hidden"><MobileLocaleSwitcher /></div>
    </div>
  );
};

export const AppHeader = (props: AppHeaderProps) => (
  <header className="sticky top-0 z-50 w-full border-b border-line bg-white">
    <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-4 py-2.5 sm:px-6 lg:grid lg:grid-cols-[minmax(315px,1fr)_minmax(0,560px)_minmax(160px,1fr)] lg:items-center lg:px-10">
      <HeaderNavigation {...props} />
      <HeaderSearch {...props} />
      <div className="absolute right-4 top-3 hidden sm:block lg:static lg:justify-self-end">
        <LocaleSwitcher showLabel={false} />
      </div>
    </div>
  </header>
);
