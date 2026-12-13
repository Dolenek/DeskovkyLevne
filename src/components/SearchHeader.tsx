import { useCallback, useRef } from "react";
import { AppHeader } from "./AppHeader";
import { ProductSearchOverlay } from "./ProductSearchOverlay";
import { useSearchHotkey } from "../hooks/useSearchHotkey";
import { useSearchOverlayState } from "../hooks/useSearchOverlayState";
import { useTranslation } from "../hooks/useTranslation";
import { buildCatalogSearchPath } from "../routing/catalogSearch";

interface SearchHeaderProps {
  query?: string;
  onNavigateToProduct: (slug: string) => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
  activePath: string;
}

export const SearchHeader = (props: SearchHeaderProps) => {
  const { t, locale } = useTranslation();
  const search = useSearchOverlayState(Number(import.meta.env.VITE_SEARCH_MAX_SERIES ?? "60"), props.query);
  const { setSearchActive } = search;
  const inputRef = useRef<HTMLInputElement>(null);
  const activate = useCallback(() => setSearchActive(true), [setSearchActive]);
  useSearchHotkey({ inputRef, onActivate: activate });
  return (
    <>
      <AppHeader
        onSearchSubmit={() => props.onNavigatePath(buildCatalogSearchPath(search.searchValue))}
        searchValue={search.searchValue}
        onSearchChange={value => {
          search.setSearchValue(value);
          setSearchActive(Boolean(value.trim()));
        }}
        onSearchFocus={activate} searchInputRef={inputRef} onLogoClick={props.onNavigateHome}
        onNavigatePath={props.onNavigatePath} activePath={props.activePath} t={t}
      />
      <ProductSearchOverlay
        visible={search.overlayVisible} loading={search.loading} error={search.error}
        results={search.overlayResults} query={search.debouncedQuery} locale={locale} t={t}
        onRetry={search.reload} onSelect={series => {
          setSearchActive(false);
          props.onNavigateToProduct(series.slug);
        }}
        onClose={() => setSearchActive(false)}
      />
    </>
  );
};
