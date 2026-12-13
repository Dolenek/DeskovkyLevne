import { SkeletonBlock } from "./SkeletonBlock";

export const ProductCardSkeleton = () => (
  <article className="flex h-full flex-col rounded-lg border border-line bg-white p-3 sm:p-4">
    <SkeletonBlock className="aspect-[4/3] w-full" />
    <div className="mt-4 flex flex-1 flex-col">
      <SkeletonBlock className="h-5 w-5/6" />
      <SkeletonBlock className="mt-2 h-5 w-3/5" />
      <SkeletonBlock className="mt-3 h-6 w-1/2" />
      <SkeletonBlock className="mt-1 h-4 w-3/4" />
    </div>
  </article>
);
