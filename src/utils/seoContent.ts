import type { LocaleKey } from "../i18n/translations";
import { buildAbsoluteUrl } from "./urls";

type LocalizedSeoCopy = Record<LocaleKey, { title: string; description: string; keywords: string[] }>;

export const CATALOG_SEO_COPY: LocalizedSeoCopy = {
  cs: {
    title: "Deskovky Levně | Srovnávač cen deskových her",
    description:
      "Sledujte historii cen deskových her u českých obchodů, filtrujte dostupnost a kategorie a porovnejte vývoj ceny v jednotlivých obchodech.",
    keywords: [
      "deskové hry",
      "srovnání cen",
      "cena deskovek",
      "předprodej",
      "skladem",
      "Tlama Games",
      "Planeta Her",
    ],
  },
  en: {
    title: "Deskovky Levně | Czech board game price tracker",
    description:
      "Track board game prices across Czech retailers, filter by availability or category, and compare the price history for each shop.",
    keywords: [
      "board games",
      "price tracker",
      "Czech board games",
      "preorder",
      "in stock",
      "Tlama Games",
      "Planeta Her",
    ],
  },
};

export const LANDING_SEO_COPY: LocalizedSeoCopy = {
  cs: {
    title: "Levné deskovky | Akční ceny deskových her",
    description:
      "Levné deskovky v českých obchodech na jednom místě. Sledujte aktuální ceny, srovnejte dostupnost a projděte historii cen.",
    keywords: [
      "levné deskovky",
      "sleva deskových her",
      "akcni deskovky",
      "deskové hry cena",
      "srovnání cen deskových her",
    ],
  },
  en: {
    title: "Affordable board games | Czech price tracker",
    description:
      "Affordable board games from Czech retailers. Compare current prices, availability, and price history by shop.",
    keywords: [
      "affordable board games",
      "board game deals",
      "Czech board games",
      "board game price tracker",
    ],
  },
};

export const buildCatalogStructuredData = (locale: LocaleKey) => {
  const content = CATALOG_SEO_COPY[locale];
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Deskovky Levně",
    url: buildAbsoluteUrl("/deskove-hry") ?? "/deskove-hry",
    inLanguage: locale === "en" ? "en" : "cs",
    description: content.description,
  };
};
