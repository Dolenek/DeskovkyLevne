# Frontend Runtime

## Routing
- Home landing page: `/`
- Legacy landing alias: `/levne-deskovky` with canonical SEO pointing to `/`
- Catalog page: `/deskove-hry`
- Search results: `/deskove-hry?q=encoded-query`; opening a link, refreshing,
  and browser Back/Forward restore the submitted query, filters, sort, and page.
  Catalog changes replace the current history entry; a new search starts a new
  entry. Browser history stores the scroll position and restores it after results
  load. Back also returns keyboard focus to the opened catalog card if its
  slug is still present and the visitor has not focused another control.
  Invalid URL selections are normalized to supported values.
- Product detail page: `/deskove-hry/:slug`
- Unknown paths render an explicit not-found screen.

All product navigation is slug-based. Product detail can be opened through an
approved alias slug, but after data loads the page replaces the browser URL and
SEO canonical link with the resolved canonical slug.

## SEO Metadata
- Browser navigation and static product previews share Open Graph and Twitter
  fields through `shared/social-tags.mjs`. The browser updates existing tags
  in place and removes fields absent from the current page.
- Product detail pages use product-specific browser and social metadata:
  `{product name} | Deskovky levně` title, a comparison-focused description
  with seller count and the same selected price as the detail hero when
  available, canonical slug URL, product `og:type`, large Twitter card, and
  Product JSON-LD.
- Browser and build-time previews share product descriptions and Product
  JSON-LD generation through `shared/product-seo.mjs`. The browser uses seller
  display names and up to eight images. Static previews use seller identifiers
  and all eligible images.
- The UI and previews share offer ordering and availability classification
  through `shared/availability.mjs`. See the
  [availability rules](../domain/product-model.md#current-offer-presentation).
- Product social images use the same first-image rules as the visible gallery:
  prefer the hero image, then gallery images, normalize `/related/` image URLs
  to `/big/`, deduplicate, and skip placeholder or thumbnail-only assets such
  as `blank.gif` and `150x150` images.
- Production prerender writes product-specific metadata into static HTML files
  under `/deskove-hry/:slug` for all catalog slugs when build-time data
  credentials are available. Crawlers that do not execute JavaScript receive
  product metadata instead of landing-page fallback metadata.

## Data Access
- Frontend runtime reads data through backend API (`VITE_API_BASE_URL`).
- `npm run dev` starts the local Go API and Vite frontend together. Local Vite
  development uses same-origin `/api/*` requests and proxies them with
  `VITE_API_PROXY_TARGET`, defaulting to `http://localhost:8080`.
- Runtime does not use browser-side direct PostgREST/Supabase reads for catalog/search/detail.
- Runtime API calls are organized through shared client/config modules (`src/services/api/*`).
- API requests retry for transient failures (HTTP 429/5xx and network errors).
- `useAsyncResource` cancels obsolete loads for search, catalog results,
  metadata, homepage sections and product detail. Changing the slug clears
  the previous product before canonical URL reconciliation.
- Core API usage:
  - Catalog/filter: `/api/v1/catalog`
  - Homepage collections and catalog grid: `/api/v1/catalog?view=cards`
  - Random homepage preview: [featured products](../api/http-api.md#get-apiv1catalogfeatured)
  - Search suggestions: `/api/v1/search/suggest`
  - Compact product detail and seller-day history: `/api/v1/products/:slug`
  - Filter options metadata: `/api/v1/meta/filter-options`
  - Price-range metadata: `/api/v1/meta/price-range`

## Runtime Tuning Environment Variables
- `VITE_API_SEARCH_LIMIT` (fallback: `VITE_SUPABASE_SEARCH_LIMIT`)
- `VITE_API_PRODUCT_HISTORY_POINTS`
- `VITE_API_FILTER_CODES` (fallback: `VITE_SUPABASE_FILTER_CODES`)
- `VITE_API_RETRY_ATTEMPTS`
- `VITE_API_RETRY_DELAY_MS`
- `VITE_SEARCH_MAX_SERIES`

## Key UI Behaviors
- Frontend uses a light DeskovkyLevně brand system: navy text, white surfaces,
  green prices and primary actions, orange discount badges, subtle borders, and shared
  header/footer components.
- Tailwind 4 compiles styles through `@tailwindcss/vite`. `src/index.css`
  explicitly scans `src/` and `index.html`; the separate scraper tree is excluded.
  `tailwind.config.js` owns brand tokens and the existing UI color palettes and
  shadow sizes. Icons use `shrink-0`; search controls use `outline-hidden` so
  forced colors retain a visible outline. `src/styles/tailwind-compat.css`
  preserves placeholder colors, border defaults, and button cursors.
  PostCSS/Autoprefixer configuration is unnecessary.
- CSS targets Safari 16.4+, Chrome 111+, and Firefox 128+. Regression checks
  cover generated styling, forced-color focus, and mobile layouts.
- Shared UI iconography uses `lucide-react` through the local `Icon`
  component so feature components do not import icon packages directly.
- Product cards and galleries use API images. Cards fit covers inside a fixed
  4:3 area so titles in each row align even when cover proportions vary.
- API-backed catalog, search overlay, landing product blocks, and product
  detail use skeleton loading states. Product images keep a skeleton placeholder
  until each image load either succeeds or fails.
- The desktop header uses a three-zone layout with centered search. Only an
  active search requests suggestions after the input settles for 400 ms.
  Editing replaces previous suggestions with a loading state during that
  interval. Fewer than two trimmed characters close the panel immediately.
  Opening or restoring a results page does not prefetch suggestions.
- The `/` key focuses the header search from non-editable page content. While
  suggestions are open, arrow keys move the highlighted suggestion and
  `Escape` dismisses pending or visible suggestions and returns focus to the
  search field without clearing the query. Moving focus outside the header
  and suggestions dismisses them without moving focus back. Enter in any search
  field always submits the current text, including after arrow navigation.
  Clicking a suggestion opens its product detail. Other buttons retain native
  keyboard activation.
- Selecting a search suggestion from a product detail immediately invalidates
  data loaded for the previous slug, so stale product data cannot restore the
  previous product route while the new request is loading.
- Search overlay deduplicates slugs in [API ranking order](../api/http-api.md#get-apiv1searchsuggest) and
  dynamically renders the number of rows that fit in the viewport minus one.
- Frontend search strips diacritics, treats punctuation and special characters
  as spaces, lowercases the query, and sends a compact token string to the API.
- The catalog's first Tab stop is a skip link that appears on focus. It moves
  focus to the results, including any active filter chips, without adding a
  browser history entry.
- Catalog has one search field in the shared header, a sort selector, wrapping
  category shortcuts, a desktop sidebar that scrolls with the page, and a
  mobile filter drawer. Only mobile displays the drawer button. The drawer locks body
  scrolling, traps focus, closes with Escape, restores trigger focus, and has a
  fixed results button displaying the current count when loaded.
- The sidebar, drawer, shortcuts and active chips share the URL selection.
  Active filter chips remove individual filters. Clearing filters preserves the
  query and sort. Pagination uses a moving five-page window and scrolls to the
  new results; there is no separate load-more control.
- Catalog sorting defaults to recommended. Name, newest, discount and price
  options use [server ordering](../api/http-api.md#get-apiv1catalog) before pagination. Price order groups offers by currency, CZK first.
  Missing prices sort last in both price directions. The numeric price filter
  only includes CZK offers. No slider is shown without a usable range.
- Enter and the search button submit the shared header form. Typing only
  updates suggestions. The grid uses the submitted query. Submission does not wait for the suggestion debounce.
- Clearing the field dismisses suggestions and returns focus to the input.
  The current catalog and its filters stay in place until submission.
- Each submission resets filters and pagination, even for the same query.
  Catalog starts without price bounds. Applying or resetting filters and
  changing pages preserves the submitted query.
- Search results use `/api/v1/catalog?q=...`, its exact total, selected server-side
  ordering with stable name/slug tie-breaks, and 24 items per page. They are not limited to suggestion candidates.
  The heading displays the submitted query; no matches show a query-specific
  empty state. Active filters can be reset from an empty result.
- Search fields and URL queries are capped at 120 characters. The URL and
  heading preserve the trimmed text; API queries use the existing normalization.
  Empty or punctuation-only submissions open the unfiltered catalog.
- Suggestion panels appear below the active search form so it remains usable
  on desktop and mobile.
- Catalog cards and suggestions share image, price, currency, availability
  and category parsing. Cards display the selected offer and can supplement
  the seller's parameters with gameplay facts from catalog metadata.
- Decorative icons are hidden from assistive technology. The enclosing links
  and buttons provide their own accessible names.
- Catalog cards use backend `seller_count` and do not render ratings,
  review counts, or favorite controls without backend data.
- Czech and English use the same set of translation keys for interface text,
  including chart controls, normalized availability and filter labels.
  Locale switching also affects number and date formatting. Catalog data text from
  the API, including product names, category tags, seller names, supplementary
  parameters, and `short_description`, is rendered as source data and is not
  translated in the browser.
- Home and its alias show category links, a heading and a catalog link.
  Between the heading and link, the [catalog overview](../api/http-api.md#get-apiv1catalogoverview)
  supplies the total number of games and accessories and the number in stock.
  The in-stock count opens the catalog with availability set to available.
  Missing counts are omitted. A random in-stock product
  appears beside the introduction on desktop and below it on mobile. The cover
  and title link to the product. If multiple covers are available, visitors
  can cycle through the selection without another request. Missing or broken
  covers are skipped. The preview disappears if no usable cover remains.
- Three independent in-stock collections show 30-day lows, verified price drops and
  newly tracked games, in that order. Cards follow the heading and catalog link directly.
  Each displays up to five cards on desktop or four below the desktop breakpoint.
  Empty sections are omitted. These previews request [catalog cards without
  totals](../api/http-api.md#get-apiv1catalog). Each section links to its
  filtered catalog, which requests an exact count for pagination. See
  [eligibility](../domain/product-model.md#search-and-filtering-semantics).
- Filtered catalog sends price range, availability, discounted state, player-count buckets, playtime buckets, age buckets, and canonical category slugs to the API for server-side filtering.
- The grid and slider request the same sorted filter values. The price-range
  request excludes the query, price inputs, sort order and page.
- Manual price bounds are normalized to non-negative values before API calls.
  Reversed bounds are ordered from lower to higher, and the normalized values
  are written back to both inputs when either input loses focus. For spans over
  6,250 CZK the first 5,000 CZK occupy 80% of the slider. Both inputs and the
  slider retain access to the full price range. Clicking or tapping the track
  moves the nearest handle. Dragging or using the keyboard changes only the
  selected bound. The handles stop at each other and remain individually
  accessible when both bounds have the same price.
- Filter metadata loads independently of results. Each missing or empty option
  group uses its static labels. Price bounds are rounded outward and hidden
  while loading, on failure or if either endpoint is null.
- Catalog, suggestions, landing product blocks, and product detail display a
  localized error with retry after API retries are exhausted. Failed requests
  clear their product results; no sample products, offers, or history are
  inserted. Landing navigation and search remain usable during a catalog failure.
- Suggestions cache only successful responses for five minutes, with at most
  50 entries per search hook. Keys include query, availability, and result
  limit. Explicit retry bypasses the cache; canceled responses cannot populate it.
- Only product detail routes request the separate chart renderer. The browser
  loads it in parallel with the product API request, including for products
  that turn out to have empty history. While the renderer loads, placeholders
  reserve space for each chart panel. If the download fails, the chart offers
  a page reload. Offers, range controls, seller toggles and statistics stay
  usable independently of the renderer.
- Product detail renders a two-column desktop hero with a wider gallery and
  narrower text/price column. On mobile the name, gameplay parameters, price,
  and offer CTA precede the compact gallery. Offers precede the history chart
  and price statistics. The multi-seller history chart has range controls,
  interactive seller visibility, a portal-rendered tooltip, and a zoomed price axis
  based on visible values. The statistics table becomes cards on small screens.
  It shows the date span, minimum, arithmetic mean and maximum of visible daily
  points per active seller and compares the current offer to that seller's
  visible minimum. Empty history stays empty even for a priced offer. A single
  observation at the current price is labeled as one record.
  History preserves each daily point's currency. A shop changing currency has
  separate lines and statistics under one visibility toggle. Comparisons only
  use amounts in the same currency. Two currencies use left and right axes.
  Three or more use synchronized panels with a common timeline.
  Supplementary parameters and a price-freshness summary
  follow the chart and statistics.
- Cards and product details read seller parameters from objects, lists, JSON
  or plain text. Lists retain repeated names. In plain text, the last nonempty
  value for each name wins. The `Herní kategorie` parameter supplies fallback
  category tags when a card has no usable tags.
- Product detail chart points prefer API `price_date` and fall back to
  `scraped_at` for raw snapshot-shaped rows.
- The API client accepts compact seller histories and legacy rows. It retains
  seller prices, list price and currency independently of each point's amount
  and currency. An empty history contributes seller fields without a chart point.
- The product-series builder groups observations by slug, then by seller.
  It processes availability and supplementary parameters once when every
  observation for the seller shares both values. When either varies, it checks
  the observation dates to resolve each field independently. Each seller
  keeps the first point for a duplicate date. The product inherits the
  primary seller's prices and independently selects its cover and description
  in presentation order. API 404 responses render the not-found state.
- When multiple [editions](../domain/product-model.md#language-editions) are
  available the detail page renders language links below the title. Unconfirmed
  editions are explicitly labeled. Cards and suggestions show the projected
  game language when available and keep separate slug links.
  Search, sitemap and static previews consume the same projected edition slugs.
- Product detail keeps seller-level current/previous/first/list prices from the
  API authoritative while using daily history only for chart points. An
  explicit missing current price is never replaced by history; history is used
  as a compatibility fallback only when the legacy snapshot shape omits the
  current-price field entirely.
- Seller metadata and current offers remain available even when a seller has
  no usable chart points. A known product without prices still renders its
  detail page; absence of price history does not imply that the product is
  missing. Zero is a valid current offer, while a missing price is omitted
  from the offers table. Missing history dates do not create chart points.
- Date-only history values are formatted as calendar dates without timezone
  conversion.
- Failed product details carry `noindex` and omit Product JSON-LD. A genuine
  API 404 remains a not-found state rather than an outage error.
- Product detail shows the in-stock count separately from the priced offer
  count. Its single action scrolls to the seller-offer section. Price-watch and
  favorite actions are not rendered until backend support exists.
- Seller-offer rows show seller, price, normalized availability, source check date,
  and an outbound shop link. Prices explicitly exclude shipping; shipping charges
  and ratings are not simulated. The first eight offers are shown initially,
  with an expandable control for all remaining offers.
- Confirmed in-stock offers come first, followed by other offers; both groups are
  ordered by currency (CZK first) and price. All offers tied for the lowest in-stock price in the selected currency are
  highlighted. The hero prefers this price; when no stock is confirmed it labels
  the lowest listed price and explicitly states that stock is not confirmed.
  SEO uses the same offer selection. Missing prices are excluded
  from offers but remain available as chart series; an empty table has an explicit
  message and the hero omits its offer CTA.
- History charts fit the viewport, including on mobile, with adaptive date ticks
  and a compact two-column seller legend below the graph. All sellers start visible.
  Each seller and currency line marks its last priced observation in the
  selected range. A line ending before the final visible day keeps its own
  endpoint, and a single observation still gets a marker.
- Product breadcrumbs are links. Gameplay parameters (players, playtime, minimum
  age, language) appear near the title when supplied by the preferred seller.
  Other parameters remain accessible through an expandable section. The freshness
  panel reports seller coverage and the latest check of any offer, while each
  offer retains its own check date.
- Whole currency amounts omit zero decimal places. Product cards use locale-aware
  shop-count plurals, contained images, availability and unbroken discount badges.
  Each card is one link. Multi-shop cards label the starting price. Players,
  duration and age take priority over a category. The grid uses two columns on
  phones. Price drop badges use the API percentage and expiry. Their title and
  accessible text give the previous price and date. The seller table shows the
  shop's list price and absolute savings separately for eligible in-stock offers.
- Suggestions and product summaries omit generic, duplicate or truncated category
  labels. Unconfirmed availability omits misleading unit counts. The description
  uses the first non-promotional seller text in presentation priority order.
- Catalog navigation and language selection remain available on mobile and tablet.
- Product galleries and prerendered previews use `shared/product-images.mjs`
  to deduplicate normalized URLs, keep the first width of each Xzone photo
  and skip `blank.gif` and `150x150` assets.
- If an image fails to load or decodes to a single pixel in either dimension,
  the gallery removes both its slide and thumbnail for the current visit.
  When no images remain it tries the other sellers' cover images, then the
  product initial. The source observations remain unchanged.
- Catalog URLs are untrusted input. Seller links are rendered only for absolute,
  credential-free HTTPS URLs. Images are accepted only from HTTPS URLs or local
  absolute paths. The same rules apply to visible UI, JSON-LD, social metadata,
  and build-time product previews.

## Seller Content Rule in UI
- Prefer `tlamagames`/`tlamagase` names, images, descriptions, and other
  presentation fields where available. This priority does not affect current
  price selection or offer ordering.
- Fallback to other seller data when preferred fields are missing.
- Availability labels are presentation-normalized in the frontend when source
  data contains schema.org values or simple encoded entities.
