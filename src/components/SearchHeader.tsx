import { useCallback, useRef, type KeyboardEvent } from "react";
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

const useHeaderSearch = (query?: string) => {
  const search = useSearchOverlayState(Number(import.meta.env.VITE_SEARCH_MAX_SERIES ?? "60"), query);
  const { setSearchActive, setSearchValue } = search;
  const inputRef = useRef<HTMLInputElement>(null);
  const activate = useCallback(() => setSearchActive(true), [setSearchActive]);
  useSearchHotkey({ inputRef, onActivate: activate });
  const changeQuery = (value: string) => {
    setSearchValue(value);
    setSearchActive(Boolean(value.trim()));
  };
  const dismiss = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (!search.suggestionsActive) return;
    event.preventDefault();
    inputRef.current?.focus();
    setSearchActive(false);
  };
  return { ...search, inputRef, activate, changeQuery, dismiss };
};

export const SearchHeader = (props: SearchHeaderProps) => {
  const { t, locale } = useTranslation();
  const search = useHeaderSearch(props.query);
  return (
    <div className="contents" onKeyDown={search.dismiss} onBlur={event => {
      if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) {
        search.setSearchActive(false);
      }
    }}>
      <AppHeader
        onSearchSubmit={() => props.onNavigatePath(buildCatalogSearchPath(search.searchValue))}
        searchValue={search.searchValue}
        onSearchChange={search.changeQuery}
        onSearchFocus={search.activate} searchInputRef={search.inputRef} onLogoClick={props.onNavigateHome}
        onNavigatePath={props.onNavigatePath} activePath={props.activePath} t={t}
      />
      <ProductSearchOverlay
        visible={search.overlayVisible} loading={search.loading} error={search.error}
        results={search.overlayResults} query={search.debouncedQuery} locale={locale} t={t}
        onRetry={search.reload} onSelect={series => {
          search.setSearchActive(false);
          props.onNavigateToProduct(series.slug);
        }}
        onClose={() => search.setSearchActive(false)}
      />
    </div>
  );
};
