import { ErrorState } from "../../components/AsyncStates";
import { ProductTile } from "../../components/ProductTile";
import { ProductCardSkeleton } from "../../components/skeleton";
import { useTranslation } from "../../hooks/useTranslation";
import { handleInAppNavigation } from "../../utils/navigation";
import type { CollectionState } from "./landingUtils";

interface CollectionProps {
  collection: CollectionState;
  onNavigate: (slug: string) => void;
  onNavigatePath: (path: string) => void;
}

export const GameCollection = ({ collection, onNavigate, onNavigatePath }: CollectionProps) => {
  const { t, locale } = useTranslation();
  const { title, hint, value, path, loading, error, reload } = collection;
  if (!loading && !error && !value.length) return null;
  return (
    <section aria-labelledby={title} aria-busy={loading}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={title} className="text-lg font-semibold leading-tight sm:text-2xl">{t(title)}</h2>
        <a href={path} onClick={(event) => handleInAppNavigation(event, () => onNavigatePath(path))}
          className="shrink-0 py-2 text-sm font-semibold text-primary hover:underline">
          {t("landingAll")} <span aria-hidden="true">→</span>
        </a>
      </div>
      <p className="mb-3 text-xs text-muted sm:text-sm">{t(hint)}</p>
      {error ? <ErrorState message={t("errorTitle")} retryLabel={t("retry")} onRetry={reload} /> : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4 lg:grid-cols-5 max-lg:[&>:nth-child(5)]:hidden">
          {loading ? Array.from({ length: 5 }, (_, index) => <ProductCardSkeleton key={index} />) :
            value.map(series => <ProductTile key={series.slug} series={series} t={t} locale={locale}
              onNavigate={onNavigate} />)}
        </div>
      )}
    </section>
  );
};
