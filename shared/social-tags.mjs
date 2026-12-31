export const socialTags = ({ title, description, canonicalUrl, imageUrl, imageAlt, type, locale }) => {
  const alt = imageUrl ? imageAlt : null;
  return [
    ["property", "og:title", title],
    ["property", "og:description", description],
    ["property", "og:type", type],
    ["property", "og:url", canonicalUrl],
    ["property", "og:site_name", "Deskovky Levně"],
    ["property", "og:image", imageUrl],
    ["property", "og:image:alt", alt],
    ["property", "og:locale", locale === "en" ? "en_US" : "cs_CZ"],
    ["name", "twitter:card", imageUrl ? "summary_large_image" : "summary"],
    ["name", "twitter:title", title],
    ["name", "twitter:description", description],
    ["name", "twitter:image", imageUrl],
    ["name", "twitter:image:alt", alt],
  ];
};
