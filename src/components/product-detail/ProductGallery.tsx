import { useMemo, useRef, useState } from "react";
import type { Translator } from "../../types/i18n";
import type { ProductSeries } from "../../types/product";
import { collectProductImageUrls } from "../../utils/productImages";
import { SkeletonImage } from "../skeleton";

type GalleryProps = { series: ProductSeries; t: Translator };
type ImageProps = { url: string; alt: string; reject: (url: string) => void; eager?: boolean };

const GalleryImage = ({ url, alt, reject, eager }: ImageProps) => (
  <SkeletonImage
    src={url}
    alt={alt}
    loading={eager ? "eager" : "lazy"}
    onError={() => reject(url)}
    onLoad={({ currentTarget }) => {
      if (currentTarget.naturalWidth <= 1 || currentTarget.naturalHeight <= 1) reject(url);
    }}
    className={alt ? "h-full max-h-[540px] w-full rounded-lg object-contain" : "h-full w-full rounded-md object-contain"}
  />
);

const useGalleryImages = (series: ProductSeries) => {
  const [failed, setFailed] = useState(() => new Set<string>());
  const images = useMemo(() => {
    const remaining = collectProductImageUrls(series).filter((url) => !failed.has(url));
    if (remaining.length) return remaining;
    const alternatives = series.sellers.flatMap((seller) => seller.heroImage ? [seller.heroImage] : []);
    return collectProductImageUrls({ galleryImages: alternatives }).filter((url) => !failed.has(url));
  }, [series, failed]);
  const reject = (url: string) =>
    setFailed((previous) => previous.has(url) ? previous : new Set(previous).add(url));
  return { images, reject };
};

export const ProductGallery = (props: GalleryProps) => (
  <GallerySlides key={props.series.slug} {...props} />
);

const GallerySlides = ({ series, t }: GalleryProps) => {
  const { images, reject } = useGalleryImages(series);
  const [activeUrl, setActiveUrl] = useState<string>();
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const activeIndex = Math.max(0, images.indexOf(activeUrl ?? ""));
  return (
    <div className="min-w-0 overflow-hidden rounded-lg bg-white">
      <div
        ref={sliderRef}
        onScroll={({ currentTarget }) => {
          const index = Math.round(currentTarget.scrollLeft / currentTarget.clientWidth);
          setActiveUrl(images[index]);
        }}
        className="custom-scrollbar flex min-w-0 snap-x snap-mandatory overflow-x-auto rounded-lg bg-white scroll-smooth"
      >
        {images.length > 0 ? (
          images.map((url, index) => (
            <div
              key={url}
              className="relative flex aspect-[4/3] max-h-64 lg:max-h-none min-w-0 w-full shrink-0 snap-center items-center justify-center"
            >
              <GalleryImage url={url} alt={`${series.label} ${index + 1}`} eager={index === 0} reject={reject} />
            </div>
          ))
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center rounded-lg bg-slate-100 text-7xl font-black text-line">
            {series.label.charAt(0)}
          </div>
        )}
      </div>
      {images.length > 1 ? (
        <GalleryThumbnails images={images} reject={reject} activeIndex={activeIndex} t={t} select={(index) => {
          const slider = sliderRef.current;
          if (slider) slider.scrollTo({ left: slider.clientWidth * index, behavior: "smooth" });
        }} />
      ) : null}
    </div>
  );
};

interface ThumbnailProps {
  images: string[];
  activeIndex: number;
  t: Translator;
  select: (index: number) => void;
  reject: ImageProps["reject"];
}

const GalleryThumbnails = ({ images, reject, activeIndex, select, t }: ThumbnailProps) => (
  <div className="custom-scrollbar mt-4 flex max-w-full gap-3 overflow-x-auto pb-2">
    {images.map((url, index) => (
      <button
        key={url}
        type="button"
        onClick={() => select(index)}
        aria-current={index === activeIndex}
        aria-label={t("galleryShowImageAria", { index: index + 1, count: images.length })}
        className={`relative h-16 w-20 lg:h-20 lg:w-24 shrink-0 overflow-hidden rounded-lg border bg-white p-1 transition ${
          index === activeIndex ? "border-primary ring-2 ring-primary/20" : "border-line"
        }`}
      >
        <GalleryImage url={url} alt="" reject={reject} />
      </button>
    ))}
  </div>
);
