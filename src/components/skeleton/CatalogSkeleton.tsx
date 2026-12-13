import { ProductCardSkeleton } from "./ProductCardSkeleton";
import { SkeletonBlock } from "./SkeletonBlock";

interface CatalogSkeletonProps {
  itemCount?: number;
}

export const CatalogSkeleton = ({ itemCount = 8 }: CatalogSkeletonProps) => (
  <section aria-label="Nacitani produktu" role="status" className="flex flex-col gap-5">
    <div>
      <SkeletonBlock className="h-7 w-72 max-w-full" />
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 xl:grid-cols-4">
      {Array.from({ length: itemCount }, (_, index) => (
        <ProductCardSkeleton key={index} />
      ))}
    </div>
    <SkeletonBlock className="h-12 w-full border border-dashed border-line" />
  </section>
);
