import { useEffect, useMemo } from "react";
import { EmptyState, ErrorState } from "../components/AsyncStates";
import { ProductDetailSkeleton } from "../components/skeleton";
import { ProductDataSummary } from "../components/product-detail/ProductDataSummary";
import { ProductGallery } from "../components/product-detail/ProductGallery";
import { ProductHero } from "../components/product-detail/ProductHero";
import { PriceHistorySection } from "../components/product-detail/PriceHistorySection";
import { SupplementaryParametersPanel } from "../components/product-detail/SupplementaryParametersPanel";
import { SellerOfferTable } from "../components/SellerOfferTable";
import { Seo } from "../components/Seo";
import { AppFooter } from "../components/ui/AppFooter";
import { useTranslation } from "../hooks/useTranslation";
import { useProductDetail } from "../hooks/useProductDetail";
import { buildProductDetailPath } from "../routing/routes";
import {
  buildProductSeoDescription,
  buildProductStructuredData,
  buildProductTitle,
} from "../utils/productSeo";
import { pickPrimaryProductImage } from "../utils/productImages";
import { buildAbsoluteUrl } from "../utils/urls";

import { SearchHeader } from "../components/SearchHeader";
import type { ProductSeries } from "../types/product";

interface ProductDetailPageProps {
  productSlug: string;
  onNavigateToProduct: (productSlug: string) => void;
  onNavigateHome: () => void;
  onNavigatePath: (path: string) => void;
  onReplacePath: (path: string) => void;
  activePath: string;
}

const OFFERS_SECTION_ID = "nabidky";

type ProductSeoProps = Pick<ProductDetailPageProps, "productSlug"> & { product: ProductSeries | null; error: string | null };

const ProductSeo = ({ product, productSlug, error }: ProductSeoProps) => {
  const { t, locale } = useTranslation();
  const canonicalPath = useMemo(
    () => buildProductDetailPath(product?.slug ?? productSlug),
    [product?.slug, productSlug],
  );
  const seoDescription = useMemo(
    () => (product ? buildProductSeoDescription(product, locale) : null),
    [locale, product],
  );
  const structuredData = useMemo(() => {
    if (!product || !seoDescription) return null;
    const canonicalUrl = buildAbsoluteUrl(canonicalPath) ?? canonicalPath;
    return buildProductStructuredData(product, canonicalUrl, locale, seoDescription);
  }, [canonicalPath, locale, product, seoDescription]);
  const ogImage = useMemo(() => (product ? pickPrimaryProductImage(product) : null), [product]);
  const keywords = product ? [product.label, ...product.categoryTags].slice(0, 8) : undefined;
  const pageTitle = product ? buildProductTitle(product) : "Deskovky Levně | Srovnávač cen deskových her";

  return (
    <Seo
      title={pageTitle}
      description={seoDescription ?? t("detailSeoFallback")}
      path={canonicalPath}
      imageUrl={ogImage}
      imageAlt={product?.label ?? null}
      locale={locale}
      type={product ? "product" : "website"}
      noIndex={!product || Boolean(error)}
      keywords={keywords}
      structuredData={structuredData ?? undefined}
    />
  );
};

const ProductInformation = ({ product }: { product: ProductSeries }) => {
  const { t, locale } = useTranslation();
  return (
    <section className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr_0.8fr]">
      <article className="min-w-0 border-t border-line pt-5">
        <h2 className="text-2xl font-semibold text-navy">{t("detailDescriptionTitle")}</h2>
        <p className="mt-4 whitespace-pre-line text-sm leading-7 text-muted">
          {product.shortDescription ?? t("detailDescriptionEmpty")}
        </p>
        <div className="mt-5 text-sm text-muted">
          {product.categoryTags.slice(0, 6).join(" · ")}
        </div>
      </article>
      <article className="min-w-0 border-t border-line pt-5">
        <h2 className="mb-4 text-xl font-semibold text-navy">{t("detailBasicInfoTitle")}</h2>
        <SupplementaryParametersPanel parameters={product.supplementaryParameters} t={t} />
      </article>
      <ProductDataSummary product={product} t={t} locale={locale} />
    </section>
  );
};

const ProductContent = ({ product, onNavigatePath }: { product: ProductSeries; onNavigatePath: (path: string) => void }) => {
  const { t, locale } = useTranslation();
  return (
    <>
      <section className="grid min-w-0 items-start gap-5 lg:gap-10 lg:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
        <div className="order-1 min-w-0 lg:order-2">
          <ProductHero
            series={product}
            locale={locale}
            offersSectionId={OFFERS_SECTION_ID}
            t={t}
            onNavigate={onNavigatePath}
          />
        </div>
        <div className="order-2 min-w-0 lg:order-1">
          <ProductGallery series={product} t={t} />
        </div>
      </section>

      <section id={OFFERS_SECTION_ID} className="scroll-mt-36 lg:scroll-mt-24">
        <h2 className="mb-5 text-2xl font-semibold text-navy">{t("detailOffersTitle")}</h2>
        <SellerOfferTable series={product} locale={locale} t={t} />
      </section>

      <PriceHistorySection
        series={product}
        locale={locale}
        priceLabel={t("price")}
        dateLabel={t("date")}
        t={t}
      />
      <ProductInformation product={product} />
    </>
  );
};

export const ProductDetailPage = (props: ProductDetailPageProps) => {
  const { t } = useTranslation();
  const { productSlug, onReplacePath, onNavigatePath } = props;
  const { product, loading, error, reload } = useProductDetail(productSlug);
  useEffect(() => {
    const canonicalSlug = product?.slug?.trim().toLowerCase();
    if (!canonicalSlug || canonicalSlug === productSlug.trim().toLowerCase()) {
      return;
    }
    onReplacePath(buildProductDetailPath(canonicalSlug));
  }, [onReplacePath, product?.slug, productSlug]);

  return (
    <div className="min-h-screen bg-background text-navy">
      <ProductSeo product={product} productSlug={productSlug} error={error} />
      <SearchHeader key={productSlug} {...props} />
      <main className="px-4 pb-12 pt-6 sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-7xl flex-col gap-8">
          {loading ? <ProductDetailSkeleton /> : null}
          {error ? <ErrorState message={t("errorTitle")} retryLabel={t("retry")} onRetry={reload} /> : null}
          {!loading && !error && !product ? (
            <EmptyState message={t("detailNotFoundDescription", { slug: productSlug })} />
          ) : null}
          {product && <ProductContent product={product} onNavigatePath={onNavigatePath} />}
        </div>
      </main>
      <AppFooter />
    </div>
  );
};
