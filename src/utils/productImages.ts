import { collectDistinctImages } from "../../shared/product-images.mjs";
import { sanitizeImageUrl } from "./urls";

interface ProductImageSource {
  heroImage?: string | null;
  galleryImages?: string[] | null;
}

export const collectProductImageUrls = (source: ProductImageSource): string[] =>
  collectDistinctImages([source.heroImage, ...(source.galleryImages ?? [])], sanitizeImageUrl);

export const pickPrimaryProductImage = (
  source: ProductImageSource
): string | null => collectProductImageUrls(source)[0] ?? null;
