import type { Translator } from "../../types/i18n";
import type { ProductSeries } from "../../types/product";
import { formatPrice } from "../../utils/numberFormat";
import { currentOffers, isSellerAvailable } from "../../utils/productOffers";
import { gameSummary, productFacts } from "../../utils/productFacts";
import { usefulCategories } from "../../utils/productPresentation";
import { compareOffersLabel, stockLabel } from "../../utils/sellerCount";
import { ProductBreadcrumb } from "./ProductBreadcrumb";
import { LanguageSelector } from "./LanguageSelector";

interface ProductHeroProps {
  series: ProductSeries;
  locale: Parameters<typeof formatPrice>[2];
  offersSectionId: string;
  t: Translator;
  onNavigate: (path: string) => void;
}

const HeroPrice = ({ series, locale, offersSectionId, t }: ProductHeroProps) => {
  const offers = currentOffers(series);
  const seller = offers[0];
  if (!seller) return <p className="mt-5 text-xl font-semibold">{t("detailPriceUnavailable")}</p>;
  const inStock = offers.filter(isSellerAvailable).length;
  const price = formatPrice(seller.latestPrice, seller.currency ?? series.currency, locale);
  return (
    <div className="mt-5 border-t border-line pt-4">
      {!inStock && <p className="text-sm text-muted">{t("detailLowestListed")}</p>}
      <p className="text-3xl font-bold text-primary sm:text-4xl">
        {offers.length > 1 ? t("productTileFrom", { price }) : price}
      </p>
      <p className="mt-1 text-sm">{inStock ? stockLabel(inStock, locale) : t("detailNoStock")}</p>
      <a href={`#${offersSectionId}`}
        className="mt-4 inline-flex min-h-11 w-full items-center justify-center rounded-md bg-primary px-6 py-3 font-semibold text-white hover:bg-emerald-700 sm:w-auto">
        {compareOffersLabel(offers.length, locale)}
      </a>
      <p className="mt-2 text-xs text-muted">{t("detailWithoutShipping")}</p>
    </div>
  );
};

export const ProductHero = (props: ProductHeroProps) => {
  const { series, locale, t, onNavigate } = props;
  const facts = gameSummary(series.supplementaryParameters, locale);
  const language = productFacts(series.supplementaryParameters, t)
    .find(fact => fact.name === t("detailLanguage"))?.value;
  const caption = [usefulCategories(series.categoryTags)[0], facts,
    (series.variants?.length ?? 0) < 2 && language].filter(Boolean).join(" · ");
  return (
    <section className="min-w-0">
      <ProductBreadcrumb label={series.label} t={t} onNavigate={onNavigate} />
      <h1 className="mt-3 break-words text-3xl font-bold leading-tight sm:text-4xl">{series.label}</h1>
      {caption && <p className="mt-2 text-sm text-muted">{caption}</p>}
      <LanguageSelector product={series} locale={locale} />
      <HeroPrice {...props} />
      {series.shortDescription && (
        <p className="mt-5 hidden text-sm leading-6 text-muted lg:line-clamp-3">{series.shortDescription}</p>
      )}
    </section>
  );
};
