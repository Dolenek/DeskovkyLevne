import type { LocaleKey } from "../i18n/translations";

export const formatSellerCount = (count: number, locale: LocaleKey): string => {
  if (locale === "en") return `${count} ${count === 1 ? "shop" : "shops"}`;
  return `${count} ${count === 1 ? "e-shop" : count >= 2 && count <= 4 ? "e-shopy" : "e-shopů"}`;
};

export const compareOffersLabel = (count: number, locale: LocaleKey) => {
  if (locale === "en") return count === 1 ? "View offer" : `Compare ${count} offers`;
  if (count === 1) return "Zobrazit nabídku";
  return `Porovnat ${count} ${count <= 4 ? "nabídky" : "nabídek"}`;
};

export const stockLabel = (count: number, locale: LocaleKey) => {
  if (locale === "en") return `In stock at ${formatSellerCount(count, locale)}`;
  return count === 1 ? "Skladem v 1 obchodě" : `Skladem ${count === 2 ? "ve" : "v"} ${count} obchodech`;
};
