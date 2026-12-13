import type { LocaleKey } from "../../i18n/translations";
import type { ProductSeries } from "../../types/product";
import { buildProductDetailPath } from "../../routing/routes";
import { editionName } from "../../utils/productPresentation";

interface LanguageSelectorProps {
  product: ProductSeries;
  locale: LocaleKey;
}

export const LanguageSelector = ({ product, locale }: LanguageSelectorProps) => {
  const editions = product.variants?.filter(item => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.slug));
  if (!editions || editions.length < 2) return null;
  const title = locale === "en" ? "Game language" : "Jazyk hry";
  return (
    <nav aria-label={title} className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1">
      <span className="text-xs text-muted">{title}</span>
      {editions.map(edition => (
        <a
          key={edition.slug}
          aria-current={edition.slug === product.slug ? "page" : undefined}
          href={buildProductDetailPath(edition.slug)}
          className="border-b-2 border-transparent py-1.5 text-sm first-letter:uppercase hover:text-primary aria-[current=page]:border-primary aria-[current=page]:font-semibold aria-[current=page]:text-primary"
        >
          {editionName(edition.language, locale)}
        </a>
      ))}
    </nav>
  );
};
