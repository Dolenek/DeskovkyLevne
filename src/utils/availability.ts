import { translate, type LocaleKey } from "../i18n/translations";

import { decodeAvailabilityLabel, normalizeAvailabilityLabel } from "../../shared/availability.mjs";
export { getAvailabilityTone } from "../../shared/availability.mjs";

const capitalizeFirst = (value: string): string =>
  value.length > 0 ? `${value.charAt(0).toUpperCase()}${value.slice(1)}` : value;

export const formatAvailabilityLabel = (
  availabilityLabel: string | null | undefined,
  locale: LocaleKey = "cs",
  fallback = translate(locale, "availabilityUnknown"),
): string => {
  if (!availabilityLabel) {
    return fallback;
  }

  const decoded = decodeAvailabilityLabel(availabilityLabel);
  if (!decoded) {
    return fallback;
  }

  const normalized = normalizeAvailabilityLabel(decoded);
  if (/^(neznama dostupnost|dostupnost neznama|unknown availability|availability unknown)/.test(normalized)) {
    return translate(locale, "availabilityUnknown");
  }
  if (["instock", "in stock", "skladem", "do kosiku"].includes(normalized)) {
    return translate(locale, "availabilityInStock");
  }
  if (["outofstock", "out of stock", "nedostupne", "vyprodano", "skladem 0 ks"].includes(normalized)) {
    return translate(locale, "availabilityUnavailable");
  }
  if (["preorder", "pre order", "predobjednavka"].includes(normalized)) {
    return translate(locale, "availabilityPreorder");
  }

  return capitalizeFirst(decoded);
};
