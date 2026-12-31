import { useCallback } from "react";
import { fetchProductDetailBySlug } from "../services/api/snapshotApi";
import { buildProductSeries } from "../utils/productSeries/buildProductSeries";
import { useAsyncResource } from "./useAsyncResource";

export const useProductDetail = (slug: string) => {
  const loadProduct = useCallback(async (signal: AbortSignal) => {
    const rows = await fetchProductDetailBySlug(slug, signal);
    return signal.aborted ? null : buildProductSeries(rows)[0] ?? null;
  }, [slug]);
  const { value: product, loading, error, reload } = useAsyncResource(loadProduct, null);
  return { product, loading, error, reload };
};
