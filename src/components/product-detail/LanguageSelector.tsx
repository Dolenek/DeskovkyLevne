import type { LocaleKey } from "../../i18n/translations";
import type { ProductSeries } from "../../types/product";
import { buildProductDetailPath } from "../../routing/routes";

const editionName = (language: string, locale: LocaleKey) => {
  if (language === "und") return locale === "en" ? "Unconfirmed" : "Neurčeno";
  if (language === "zxx") return locale === "en" ? "Language independent" : "Bez textu";
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return language.split("-").map(code =>
    /^[a-z]{2}$/.test(code) ? names.of(code) ?? code : code
  ).join(" + ");
};

interface LanguageSelectorProps {
  product: ProductSeries;
  locale: LocaleKey;
}

export const LanguageSelector = ({ product, locale }: LanguageSelectorProps) => {
  const editions = product.variants?.filter(item => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(item.slug));
  if (!editions || editions.length < 2) return null;
  const title = locale === "en" ? "Game language" : "Jazyk hry";
  return (
    <nav aria-label={title} className="mb-5 flex flex-wrap items-center gap-2">
      <span className="mr-1 text-sm font-bold text-navy">{title}</span>
      {editions.map(edition => (
        <a
          key={edition.slug}
          aria-current={edition.slug === product.slug ? "page" : undefined}
          href={buildProductDetailPath(edition.slug)}
          className="rounded-lg border border-line px-3 py-2 text-sm font-semibold text-primary first-letter:uppercase hover:bg-emerald-50 aria-[current=page]:bg-primary aria-[current=page]:text-white"
        >
          {editionName(edition.language, locale)}
        </a>
      ))}
    </nav>
  );
};
