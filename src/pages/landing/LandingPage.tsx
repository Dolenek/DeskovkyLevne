import { SearchHeader } from "../../components/SearchHeader";
import { Seo } from "../../components/Seo";
import { AppFooter } from "../../components/ui/AppFooter";
import { useTranslation } from "../../hooks/useTranslation";
import { buildProductDetailPath } from "../../routing/routes";
import { buildAbsoluteUrl } from "../../utils/urls";
import { LANDING_SEO_COPY } from "../../utils/seoContent";
import { CategoryLinks } from "../search/CatalogToolbar";
import { GameCollection } from "./LandingSections";
import { LandingIntro } from "./LandingIntro";
import { useCollections, type CollectionState } from "./landingUtils";

interface LandingPageProps {
  onNavigateToProduct: (slug: string) => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
  activePath: string;
}

const LandingSeo = ({ collections }: { collections: CollectionState[] }) => {
  const { locale, t } = useTranslation();
  const copy = LANDING_SEO_COPY[locale].levne;
  const lists = collections.filter(section => section.value.length).map(section => ({
    "@context": "https://schema.org", "@type": "ItemList", name: t(section.title),
    itemListElement: section.value.map((series, index) => ({
      "@type": "ListItem", position: index + 1, name: series.label,
      url: buildAbsoluteUrl(buildProductDetailPath(series.slug)) ?? buildProductDetailPath(series.slug),
    })),
  }));
  const page = {
    "@context": "https://schema.org", "@type": "WebPage", name: copy.title,
    description: copy.description, url: buildAbsoluteUrl("/") ?? "/", inLanguage: locale,
  };
  return <Seo {...copy} path="/" locale={locale} structuredData={[page, ...lists]} />;
};

export const LandingPage = (props: LandingPageProps) => {
  const { t } = useTranslation();
  const collections = useCollections();
  return (
    <div className="min-h-screen bg-background text-navy">
      <LandingSeo collections={collections} />
      <SearchHeader {...props} />
      <main className="px-4 pb-12 sm:px-6 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <CategoryLinks t={t} onNavigatePath={props.onNavigatePath} />
          <div className="flex flex-col gap-6 sm:gap-9">
            <LandingIntro onNavigatePath={props.onNavigatePath} onNavigate={props.onNavigateToProduct} />
            {collections.map(collection => <GameCollection key={collection.title} collection={collection}
              onNavigate={props.onNavigateToProduct} onNavigatePath={props.onNavigatePath} />)}
            {collections.every(section => !section.loading && !section.error && !section.value.length) &&
              <p>{t("emptyState")} <a className="underline" href="/deskove-hry">{t("navCatalog")}</a></p>}
          </div>
        </div>
      </main>
      <AppFooter />
    </div>
  );
};
