import { ArrowRight, Dice5 } from "lucide-react";
import { useState } from "react";
import { SkeletonImage } from "../../components/skeleton";
import { SkeletonBlock } from "../../components/skeleton/SkeletonBlock";
import { useAsyncResource } from "../../hooks/useAsyncResource";
import { fetchCatalogOverview } from "../../services/api/catalogApi";
import { useTranslation } from "../../hooks/useTranslation";
import { buildCatalogStatePath, readCatalogSelection } from "../../routing/catalogState";
import { buildProductDetailPath } from "../../routing/routes";
import { fetchFeaturedProducts } from "../../services/api/featuredApi";
import type { ProductSeries } from "../../types/product";
import { handleInAppNavigation } from "../../utils/navigation";
import { formatPrice } from "../../utils/numberFormat";
import { formatSellerCount } from "../../utils/sellerCount";

interface IntroProps {
  onNavigate: (slug: string) => void;
  onNavigatePath: (path: string) => void;
}

const emptySelection: ProductSeries[] = [];

const RandomGame = ({ games, onNavigate }: { games: ProductSeries[] } & Pick<IntroProps, "onNavigate">) => {
  const { t, locale } = useTranslation();
  const [index, setIndex] = useState(0);
  const [failed, setFailed] = useState<string[]>([]);
  const available = games.filter(game => game.heroImage && !failed.includes(game.slug));
  if (!available.length) return null;
  const game = available[index % available.length];
  const price = formatPrice(game.latestPrice, game.currency, locale);
  const shops = game.sellerCount ?? game.sellers.length;
  return (
    <aside aria-label={t("landingRandom")}
      className="relative flex min-w-0 items-center gap-4 rounded-lg border border-line bg-white p-3 lg:gap-6 lg:p-5">
      <div className="relative size-28 shrink-0 sm:size-32 lg:size-44">
        <SkeletonImage key={game.slug} src={game.heroImage ?? undefined} alt="" className="size-full object-contain"
          onError={() => setFailed(previous => [...previous, game.slug])} />
      </div>
      <div className="min-w-0">
        <p className="text-xs font-medium text-muted sm:text-sm">{t("landingRandom")}</p>
        <div aria-live="polite" aria-atomic="true">
          <h2 className="mt-1 line-clamp-2 break-words font-bold leading-tight sm:text-xl lg:text-2xl">
            <a href={buildProductDetailPath(game.slug)} onClick={event => handleInAppNavigation(event, () => onNavigate(game.slug))}
              className="after:absolute after:inset-0 hover:underline">{game.label}</a>
          </h2>
          <div className="mt-2 flex flex-wrap items-baseline gap-x-3">
            <p className="text-lg font-bold text-primary sm:text-xl">{shops > 1 ? t("productTileFrom", { price }) : price}</p>
            <p className="text-xs text-muted sm:text-sm">{formatSellerCount(shops, locale)}</p>
          </div>
        </div>
        {available.length > 1 && (
          <button type="button" onClick={() => setIndex(current => current + 1)}
            className="relative -mb-2 mt-1 flex min-h-11 items-center gap-2 text-sm font-semibold hover:underline">
            <Dice5 className="size-4" aria-hidden="true" />{t("landingNext")}
          </button>
        )}
      </div>
    </aside>
  );
};

const inStockPath = buildCatalogStatePath("", { ...readCatalogSelection(""), availabilityFilter: "available" });

const CatalogCounts = ({ onNavigatePath }: Pick<IntroProps, "onNavigatePath">) => {
  const { t, locale } = useTranslation();
  const { value: overview } = useAsyncResource(fetchCatalogOverview, null);
  if (!overview || !Number.isSafeInteger(overview.total) || overview.total < 0) return null;
  const { total, available } = overview;
  const showAvailable = Number.isSafeInteger(available) && available >= 0 && available <= total;
  return (
    <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm tabular-nums @md:gap-x-6 @md:text-base">
      <span className="whitespace-nowrap">
        <strong className="text-lg @max-[21rem]:block @md:text-2xl">{total.toLocaleString(locale)}</strong> {t("landingTracked")}
      </span>
      {showAvailable && (
        <a href={inStockPath} onClick={event => handleInAppNavigation(event, () => onNavigatePath(inStockPath))}
          className="whitespace-nowrap border-l border-line pl-4 text-emerald-700 underline-offset-4 hover:underline @md:pl-6">
          <strong className="text-lg @max-[21rem]:block @md:text-2xl">{available.toLocaleString(locale)}</strong> {t("landingInStock")}
        </a>
      )}
    </div>
  );
};

export const LandingIntro = ({ onNavigate, onNavigatePath }: IntroProps) => {
  const { t } = useTranslation();
  const { value, loading, error, reload } = useAsyncResource(fetchFeaturedProducts, emptySelection);
  return (
    <div className="mt-5 grid items-center gap-5 sm:mt-8 md:grid-cols-2 lg:gap-12">
      <div className="@container">
        <h1 className="text-balance text-2xl font-bold leading-tight tracking-tight sm:text-3xl lg:text-4xl xl:text-[2.5rem]">
          {t("landingHeading")}
        </h1>
        <CatalogCounts onNavigatePath={onNavigatePath} />
        <a href="/deskove-hry" onClick={event => handleInAppNavigation(event, () => onNavigatePath("/deskove-hry"))}
          className="mt-4 inline-flex min-h-11 items-center gap-3 rounded-lg bg-primary px-5 text-sm font-semibold text-white hover:bg-emerald-700 sm:mt-5">
          {t("landingBrowse")}
          <ArrowRight className="size-4" aria-hidden="true" />
        </a>
      </div>
      {loading && <SkeletonBlock className="h-36 sm:h-48 lg:h-56" />}
      {error && <button type="button" onClick={reload} className="justify-self-center text-sm underline">
        {t("landingRandom")} · {t("retry")}
      </button>}
      {!loading && !error && <RandomGame games={value} onNavigate={onNavigate} />}
    </div>
  );
};
