import { useEffect, useMemo } from "react";
import type { LocaleKey } from "../i18n/translations";
import { socialTags } from "../../shared/social-tags.mjs";
import { buildAbsoluteUrl } from "../utils/urls";

interface SeoProps {
  title: string;
  description?: string | null;
  path?: string;
  imageUrl?: string | null;
  imageAlt?: string | null;
  type?: "website" | "article" | "product";
  locale?: LocaleKey;
  noIndex?: boolean;
  keywords?: string[];
  structuredData?: Record<string, unknown> | Record<string, unknown>[];
}

const updateHeadTag = (
  attribute: "name" | "property" | "rel",
  key: string,
  value?: string | null,
) => {
  const tag = attribute === "rel" ? "link" : "meta";
  const existing = document.head.querySelector(`${tag}[${attribute}="${key}"]`);
  if (!value) {
    existing?.remove();
    return;
  }
  const element = existing ?? document.createElement(tag);
  element.setAttribute(attribute, key);
  element.setAttribute(tag === "link" ? "href" : "content", value);
  if (!existing) document.head.appendChild(element);
};

const updateJsonLd = (structuredData: SeoProps["structuredData"]) => {
  const existing = document.getElementById("seo-jsonld") as HTMLScriptElement | null;
  if (!structuredData) {
    existing?.remove();
    return;
  }
  const script = existing ?? document.createElement("script");
  script.type = "application/ld+json";
  script.id = "seo-jsonld";
  script.text = JSON.stringify(structuredData);
  if (!existing) document.head.appendChild(script);
};

export const Seo = ({
  title, description, path, imageUrl, imageAlt, type = "website",
  locale = "cs", noIndex = false, keywords, structuredData,
}: SeoProps) => {
  const canonicalUrl = useMemo(() => buildAbsoluteUrl(path ?? "/"), [path]);
  const ogImage = useMemo(() => buildAbsoluteUrl(imageUrl), [imageUrl]);
  const keywordContent = keywords?.map(entry => entry.trim()).filter(Boolean).join(", ");

  useEffect(() => {
    document.title = title;
    updateHeadTag("name", "description", description);
    updateHeadTag("name", "keywords", keywordContent);
    updateHeadTag("name", "robots", noIndex ? "noindex,nofollow" : "index,follow");
    updateHeadTag("rel", "canonical", canonicalUrl);
    const tags = socialTags({ title, description, canonicalUrl, imageUrl: ogImage, imageAlt, type, locale });
    for (const [attribute, key, content] of tags) updateHeadTag(attribute, key, content);
    updateJsonLd(structuredData);
  }, [title, description, canonicalUrl, ogImage, imageAlt, type, locale, noIndex, keywordContent, structuredData]);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  return null;
};
