export function socialTags(page: {
  title: string;
  description?: string | null;
  canonicalUrl: string | null;
  imageUrl: string | null;
  imageAlt?: string | null;
  type: "website" | "article" | "product";
  locale: "cs" | "en";
}): Array<["property" | "name", string, string | null | undefined]>;
