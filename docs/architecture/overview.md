# Architecture Overview

## System Components
- Frontend SPA: React + Vite + TypeScript (`src/`).
- Backend read API: Go service (`apps/api-go`) exposing `/api/v1/*`.
- Database: Postgres/Supabase as source of truth.
- Optional cache: Redis for API read-path caching.
- Shared availability rules: `shared/availability.mjs`, consumed by frontend
  offers/SEO and the Node product-preview generator, with TypeScript declarations.

## Read Models
- The optional [compact writer](../operations/offer-history.md) separates
  full product copies from source check receipts. Both storage modes expose
  the same catalog and seller-day relations.
- `catalog_slug_state`: default runtime catalog/search/filter source, one row per canonical slug.
  A stored generated column supplies the [normalized suggestion title](../domain/product-model.md#search-and-filtering-semantics).
- `catalog_slug_seller_state`: one row per `slug + seller`, includes per-seller history points and seller-level facts.
- `catalog_daily_price_history`: seller-day price checks used by product detail
  history charts, 30-day lows and first tracked dates.
- `canonical_products` and `canonical_product_aliases`: reviewed product identity
  overrides used to resolve known cross-seller or renamed duplicate slugs.
- `canonical_product_alias_candidates`: review queue for suggested aliases; rows
  here do not affect runtime identity until approved into `canonical_product_aliases`.
- Legacy materialized views `catalog_slug_summary` and `catalog_slug_seller_summary` can remain available for operational fallback but are not the default API source.

## Runtime Data Flow
1. Browser requests catalog/search/detail data from Go API.
2. API resolves product aliases with `canonical_product_slug(...)` and reads
   Postgres state tables and seller-day history. Runtime endpoints do not expose
   raw snapshot rows.
3. API applies route-level request deadlines and DB context cancellation.
4. The HTTP service depends on narrow catalog and snapshot repository contracts;
   production repositories use PostgreSQL while tests can provide deterministic
   in-memory collaborators without changing endpoint behavior.
5. API optionally serves cached responses from Redis with cancellation-safe
   singleflight cache-miss coalescing, cache diagnostics, and a versioned cache
   namespace. The shared cache loader discards partial repository results on
   failure. Errors are returned to callers and never written to Redis.
   Featured requests share a cached candidate pool. In the canonical catalog,
   PostgreSQL draws eligible slugs before loading card fields and discounts
   for that pool. Go samples each response separately.
   See [Featured products](../api/http-api.md#get-apiv1catalogfeatured).
6. Product detail responses nest compact history below seller metadata; the
  frontend expands this transport shape into independent seller and currency series.
7. PostgreSQL projects [verified drops](../domain/product-model.md#verified-price-drops)
   per source offer at refresh. The catalog joins the selected seller and check.
   The recent feed can include other sellers. Expiry is evaluated at read time.
8. Frontend requests cancel obsolete loads and expose recoverable errors without
   inventing product data. See [Frontend Runtime](../frontend/runtime.md).

## Security Boundaries
- Browser traffic reaches the Go API through the versioned nginx reverse-proxy
  configuration. The API container port is published on loopback only.
- Build-time Supabase access uses the anonymous key only to select
  `catalog_slug_state` and `catalog_slug_seller_state`; anonymous and
  authenticated Data API clients cannot execute catalog maintenance routines.
- Every PostgreSQL connection used by the Go service switches to the NOLOGIN
  group role `tlamasite_api`. That role can select the API read models and
  resolve canonical slugs, but cannot read raw snapshots, write catalog state,
  or execute refresh routines.
- Refresh and alias-maintenance jobs switch explicitly to
  `tlamasite_maintenance`. The role is not exposed to anonymous Data API users.
- Forwarded client-address headers are accepted only when the direct peer is in
  `API_TRUSTED_PROXY_CIDRS`; other requests use the socket peer address.

## Build-Time Data Flow
1. `scripts/generate-sitemap.mjs` generates `public/sitemap.xml`.
2. `vite build` creates SPA assets.
3. `scripts/prerender.mjs` prerenders static HTML into `dist/`.

Build-time slug source is `catalog_slug_state`. If Supabase credentials are missing, build-time scripts fall back to static routes only.

## Production Delivery
GitHub Actions validates `main`. An outbound-only systemd deployment agent on
the production host checks the exact revision's CI result, builds a separate
release, and activates the frontend and Docker Compose API stack with smoke
checks and rollback. See [Continuous Deployment](../operations/continuous-deployment.md).

## Design Decisions
- Slug-first routing and data identity (`product_name_normalized`).
- Approved aliases can map scraped slugs and seller-specific product codes to a
  reviewed canonical slug; raw snapshots are not rewritten.
- Multi-seller history remains parallel, never merged into one synthetic series.
- Seller-priority content selection: prefer `tlamagames`/`tlamagase`, then fallback.
- The catalog stores the [selected offer](../domain/product-model.md#current-offer-presentation)
  separately from the preferred presentation seller during refresh.
- A read-model trigger enforces presentation priority independently for names,
  hero images, galleries, descriptions, and supplementary parameters.
- Canonical slug resolution only attempts seller/code matching when both keys
  are present; slug-only lookups use the alias slug index directly.
- Go API is the canonical runtime read interface; direct client reads from raw snapshot tables are operationally deprecated and gated by explicit cutover SQL.
- Product detail history uses seller-day checks and `history_points` bounds each
  seller independently without changing slug identity semantics.
- Catalog/search/meta read relation defaults to `public.catalog_slug_state` and can be switched with `API_CATALOG_SUMMARY_RELATION` for operational fallback.
- Alias candidates are generated from conservative evidence such as same
  seller/product-code duplicate slugs and small shared-EAN groups, but candidates
  require review before public catalog identity changes.
- `/health` is process liveness, `/ready` checks PostgreSQL, and `/version`
  identifies the deployed build.

## Catalog Navigation and Ordering
The frontend serializes filters, sort and page into the catalog URL and restores
scroll positions from browser history. The API applies catalog filters and ordering
before pagination and isolates cache entries by sort, count mode and projection.
For the canonical catalog, one SQL statement selects an ordered
page of slugs, then reads the requested fields by slug and repeats the order
for that page. This keeps images, parameters and history out of the optional
count window. Homepage collections request only the first cards. For in-stock
30-day lows, the API can check history in recommendation order and stop as
soon as the preview is full.

The price slider uses the same facets independently of page and price limits.
It restricts matching offers to CZK before computing both bounds. Only the
verified discount filter needs the price-drop join. PostgreSQL can read
from each end of the price index and skip the second lookup if the first
finds no qualifying price.

The random game preview loads independently from the featured product pool. See
[Frontend Runtime](../frontend/runtime.md) and [HTTP API](../api/http-api.md).
