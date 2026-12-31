import { Search } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import type { ProductSearchResult } from "../types/product";
import { formatPrice } from "../utils/numberFormat";
import type { TranslationHook } from "../hooks/useTranslation";
import { useDynamicSearchResultLimit } from "../hooks/useDynamicSearchResultLimit";
import { useSearchOverlayKeyboard } from "../hooks/useSearchOverlayKeyboard";
import { useSearchOverlayPosition } from "../hooks/useSearchOverlayPosition";
import { SearchOverlaySkeleton } from "./skeleton";
import { SearchKeyboardHints } from "./search-overlay/SearchKeyboardHints";
import { SearchOverlayResultsList } from "./search-overlay/SearchOverlayResultsList";

interface ProductSearchOverlayProps {
  visible: boolean;
  loading: boolean;
  error: string | null;
  results: ProductSearchResult[];
  query: string;
  locale: Parameters<typeof formatPrice>[2];
  t: TranslationHook["t"];
  onRetry: () => void;
  onSelect: (series: ProductSearchResult) => void;
  onClose: () => void;
}

type OverlayContentProps = Omit<ProductSearchOverlayProps, "visible" | "onClose"> & {
  activeIndex: number;
  listRef: RefObject<HTMLUListElement | null>;
  onActivateIndex: (index: number) => void;
};

const renderOverlayContent = (props: OverlayContentProps): ReactNode => {
  const { loading, error, results, query, locale, t, onRetry, onSelect, activeIndex, listRef, onActivateIndex } = props;
  if (loading) {
    return <SearchOverlaySkeleton />;
  }
  if (error) {
    return (
      <div className="flex flex-col items-center gap-3 py-4 text-center">
        <p className="text-sm text-rose-600">{t("errorTitle")}</p>
        <button
          type="button"
          onClick={onRetry}
          className="rounded-lg bg-primary px-4 py-2 text-sm font-bold text-white transition hover:bg-emerald-700"
        >
          {t("retry")}
        </button>
      </div>
    );
  }
  if (results.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted">
        {t("searchNoResults", { term: query })}
      </p>
    );
  }
  return (
    <SearchOverlayResultsList
      results={results}
      activeIndex={activeIndex}
      locale={locale}
      listRef={listRef}
      onActivateIndex={onActivateIndex}
      onSelect={onSelect}
    />
  );
};

const useOverlay = ({ visible, onClose, ...contentProps }: ProductSearchOverlayProps) => {
  const { results, loading, error } = contentProps;
  const top = useSearchOverlayPosition(visible);
  const { headerRef, hintsRef, listRef, panelRef, visibleResultLimit } =
    useDynamicSearchResultLimit({
      visible,
      resultCount: loading || error ? 0 : results.length,
    });
  const fallbackResultLimit = Math.min(results.length, 10);
  const effectiveResultLimit = visibleResultLimit || fallbackResultLimit;
  const visibleResults = results.slice(0, effectiveResultLimit);
  const selectableCount = loading || error ? 0 : visibleResults.length;
  const { activeIndex, setActiveIndex } = useSearchOverlayKeyboard({
    visible,
    resultCount: selectableCount,
    onClose,
  });

  return { top, headerRef, hintsRef, listRef, panelRef, visibleResults, activeIndex, setActiveIndex };
};

export const ProductSearchOverlay = (props: ProductSearchOverlayProps) => {
  const { top, headerRef, hintsRef, listRef, panelRef, visibleResults, activeIndex, setActiveIndex } = useOverlay(props);
  const { visible, onClose, ...contentProps } = props;
  if (!visible) return null;

  return (
    <div style={{ paddingTop: top }} className="fixed inset-0 z-40 flex items-start justify-center px-4 sm:px-6 lg:px-10">
      <button
        type="button"
        className="absolute inset-0 bg-navy/15"
        onClick={onClose}
        aria-label={contentProps.t("searchOverlayClose")}
      />
      <div
        ref={panelRef}
        style={{ maxHeight: `calc(100dvh - ${top + 16}px)` }}
        className="relative z-10 flex w-full max-w-3xl flex-col rounded-lg border border-line bg-white p-3 shadow-lg"
      >
        <div
          ref={headerRef}
          className="mb-3 flex items-center justify-center gap-2 text-sm font-semibold text-navy"
        >
          <Search className="h-4 w-4 text-primary" aria-hidden="true" />
          {contentProps.t("searchResultsTitle")}
        </div>
        <div className="overflow-y-auto pr-1">
          {renderOverlayContent({
            ...contentProps,
            results: visibleResults,
            activeIndex,
            onActivateIndex: setActiveIndex,
            listRef,
          })}
        </div>
        <SearchKeyboardHints ref={hintsRef} t={contentProps.t} />
      </div>
    </div>
  );
};
