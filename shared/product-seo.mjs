import { mapAvailabilityToSchema } from "./availability.mjs";
import { sanitizeExternalHttpsUrl } from "./public-url-safety.mjs";

export const buildProductTitle = ({ label }) => `${label} | Deskovky levně`;

const sellerCountText = (count, locale) => {
  if (locale === "en") return count === 1 ? "1 shop" : `${count} shops`;
  return count === 1 ? "1 e-shopu" : `${count} e-shopech`;
};

export const productDescription = (label, count, price, locale = "cs") => {
  const shops = sellerCountText(Math.max(count, 1), locale);
  const intro = locale === "en"
    ? `Compare offers for ${label} across ${shops}.`
    : `Srovnejte nabídky hry ${label} v ${shops}.`;
  const withPrice = locale === "en"
    ? `Current lowest price ${price}. Track availability and price history.`
    : `Nejlevněji aktuálně ${price}. Sledujte dostupnost a historii cen.`;
  const withoutPrice = locale === "en"
    ? "Track availability and price history across Czech board game shops."
    : "Sledujte dostupnost a historii cen v českých obchodech.";
  const clean = `${intro} ${price ? withPrice : withoutPrice}`.replace(/\s+/g, " ").trim();
  return clean.length <= 200 ? clean : `${clean.slice(0, 197)}...`;
};

export const productSchema = (
  product, { canonicalUrl, description, images, locale = "cs", sellerName = (id) => id },
) => ({
  "@context": "https://schema.org",
  "@type": "Product",
  name: product.label,
  description,
  sku: product.primaryProductCode ?? product.slug,
  productID: product.slug,
  url: canonicalUrl,
  image: images,
  category: product.categoryTags,
  offers: product.sellers
    .filter((offer) => offer.latestPrice !== null)
    .map((offer) => ({
      "@type": "Offer",
      url: sanitizeExternalHttpsUrl(offer.url) ?? canonicalUrl,
      priceCurrency: offer.currency ?? product.currency ?? "CZK",
      price: offer.latestPrice,
      availability: mapAvailabilityToSchema(offer.availabilityLabel),
      itemCondition: "https://schema.org/NewCondition",
      seller: { "@type": "Organization", name: sellerName(offer.seller ?? "unknown") },
    })),
  inLanguage: locale,
});
