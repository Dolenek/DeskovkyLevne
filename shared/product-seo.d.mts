import type { Offer } from "./availability.mjs";

export function buildProductTitle(product: { label: string }): string;
export function productDescription(
  label: string, count: number, price: string | null, locale?: "cs" | "en",
): string;
export function productSchema(product: {
  label: string;
  slug: string;
  primaryProductCode: string | null;
  currency?: string | null;
  categoryTags: string[];
  sellers: Offer[];
}, page: {
  canonicalUrl: string;
  description: string;
  images: string[];
  locale?: "cs" | "en";
  sellerName?: (id: string) => string;
}): Record<string, unknown>;
