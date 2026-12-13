import type { LocaleKey } from "../i18n/translations";

const genericCategory = /^(deskové hry?|desková hra|hry|distributoři|distributor|výrobci|board games?|games|distributors?|kategorie|produkty)$/iu;

export const usefulCategories = (tags: string[]) => {
  const distinct = new Map<string, string>();
  for (const raw of tags) {
    const tag = raw.replace(/\s+/g, " ").trim();
    if (!tag || genericCategory.test(tag) || /…|\.\.\./.test(tag)) continue;
    const key = tag.toLocaleLowerCase("cs").replace(/\s+hry$/, "");
    if (!distinct.has(key)) distinct.set(key, tag);
  }
  return [...distinct.values()];
};

export const editionName = (language: string | undefined, locale: LocaleKey) => {
  if (!language) return "";
  if (language === "und") return locale === "en" ? "Language unspecified" : "Jazyk neuveden";
  if (language === "zxx") return locale === "en" ? "Language independent" : "Bez textu";
  const names = new Intl.DisplayNames([locale], { type: "language" });
  return language.split("-").filter(code => /^[a-z]{2}$/.test(code))
    .map(code => names.of(code) ?? code).join(" + ");
};

const promotion = /▶|doprava zdarma|rychl[áa] doprava|knihkupectví po|produktů skladem|nakupte u nás|objednejte (si )?(ještě )?dnes|free shipping|add to cart|https?:\/\//iu;

export const gameDescription = (description?: string | null) => {
  const text = description?.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  return text && !promotion.test(text) ? text : null;
};
