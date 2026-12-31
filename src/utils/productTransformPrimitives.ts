import type { ProductRow } from "../types/product";
import { sanitizeImageUrl } from "./urls";

export const slugify = (value: string): string =>
  value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .trim();

export const toOptionalText = (value: string | null | undefined): string | null => {
  if (!value) {
    return null;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export const toNumericPrice = (price: unknown): number | null => {
  if (price === null || price === undefined) {
    return null;
  }
  if (typeof price === "string" && price.trim().length === 0) {
    return null;
  }
  const numeric = typeof price === "number" ? price : Number(price);
  return Number.isFinite(numeric) ? Number(numeric.toFixed(2)) : null;
};

const galleryEntries = (value: string): unknown[] => {
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed;
  } catch {
    // Older rows can contain a delimiter-separated list instead of JSON.
  }
  return value.split(/[\n,;]/g);
};

export const normalizeGalleryArray = (value: ProductRow["gallery_image_urls"]): string[] => {
  const entries = typeof value === "string" ? galleryEntries(value) : value;
  if (!Array.isArray(entries)) return [];
  return entries
    .map(entry => typeof entry === "string" ? sanitizeImageUrl(entry) : null)
    .filter((entry): entry is string => Boolean(entry));
};
