# Product Domain Model

## Canonical Identifier
- Canonical product identity is `product_name_normalized` (slug).
- Routes, links, and detail lookups must use slug only (`/deskove-hry/:slug`).
- `product_code` is not a routing identifier.
- Scraped slugs can resolve through `canonical_product_aliases` when a product
  has been reviewed as the same item across sellers, renamed pages, or duplicate
  seller slugs.
- Alias resolution never rewrites raw snapshots. It changes only read models and
  API lookup behavior.
- `canonical_product_alias_candidates` is a review queue only. Candidate rows do
  not affect public catalog/search/detail responses.

## Language Editions
- Compact history groups individual shop offers by canonical family, then
  by game language. Reviewed aliases take precedence. Structured game language
  outranks an explicit title suffix. Website language is ignored.
- The Czech edition retains the family slug when present. Siblings use a
  language suffix. A multilingual key joins sorted language codes with a
  hyphen. `zxx` identifies language-independent products and `und` unknown
  language. Missing evidence cannot assign historical checks to a known edition.
- A shop can reuse a code across multiple slugs. Keep each distinct source
  slug addressable while comparing adjacent records within the seller/code
  stream. The latest evidence determines the current edition for each slug.
- Within a slug and seller, multiple approved names of one code share a
  single current offer. Its latest check wins before price comparison.
  Daily opening, closing and range include checks under all those names.
  A check of another code never advances the selected offer's verification
  time. A daily chart point can come from a different code if only that
  code was checked on the date shown.
- A confirmed closed shop retains its history. Its catalog seller row has
  no current price or purchase URL and cannot win the live offer comparison.
- For each routed slug and seller, the current catalog compares codes checked
  within 24 elapsed hours of the latest successful check in that group,
  including the cutoff. The window uses observation time, independent of
  midnight and refresh time. A shop with one code retains its last check.
  A newer check at another shop or for another language cannot displace it.
- Eligible codes rank by confirmed availability, CZK, currency code, lower
  price and stable source code. Daily charts apply this ranking only to codes
  actually checked on the given Prague date, without the current catalog window.
- See [offer history](../operations/offer-history.md) for storage and rollout.

## Seller Granularity
- Snapshot and history data must be preserved per seller.
- Price history visualization must show all available sellers in parallel.
- Product detail history points represent seller-day checks from daily history,
  including days where price did not change.
- No seller history merging into a single synthetic line.
- History bounding controls (for example API `history_points`) apply per seller
  so one seller cannot displace another, and must never merge sellers.
- Seller-offer presentation must not invent values that are not in the read
  model. Shipping prices, shop ratings, and price-watch state require explicit
  backend data before they can appear as factual UI fields.

## Current Offer Presentation
- On each slug write, `catalog_current_offer` selects a priced row from
  `catalog_slug_seller_state`. It prefers confirmed stock, then CZK,
  then other currencies in code order, then lower price within the same
  currency and finally ascending seller ID. No exchange rate is assumed. A slug with no priced seller has a null offer.
- `offer_seller` supplies currency, current, previous, first and list prices,
  price movement, stock labels, source URL and check time. `primary_seller`
  supplies presentation and the catalog code used by allowlists.
- Price filtering, price bounds, discount filtering, ordering, suggestions
  and featured products use the selected offer. Only [verified price drops](#verified-price-drops) qualify for badges.
- Numeric catalog bounds and range filters apply only to selected CZK offers.
  Without a numeric filter all currencies remain eligible. Price sorting groups
  priced offers by currency (CZK first, then code) before comparing amounts.
  See [catalog parameters](../api/http-api.md#get-apiv1catalog).
- Confirmed in-stock offers are prioritized, with each availability group ordered
  by currency and current price. Unknown availability and preorders do not count as in stock.
- The lowest in-stock offer drives the detail hero when available. Otherwise the
  hero explicitly labels the lowest listed price without asserting stock.
- Missing current prices are not offers; zero remains a valid current price.
- Availability classification checks preorders first, explicit unavailability
  (including `skladem 0 ks`) second, and stock signals last. Negative labels such as `Není skladem` and
  `Not in stock` therefore never imply stock. Czech diacritics, whitespace,
  simple HTML entities, and schema.org availability URLs are normalized.
- The same classification drives UI offers and runtime/static Product JSON-LD.
  Unknown availability is omitted from JSON-LD rather than asserted as stock.
- Offer check timestamps remain per seller; the newest timestamp does not imply
  that every seller was checked at that time. Prices exclude shipping.

## Presentation Priority Rule
- For hero image, description, and similar display text:
  1. Prefer `tlamagames` and `tlamagase`
  2. Fallback to another seller only when preferred data is missing
- Catalog presentation fallback is applied independently per field, so one
  missing TLAMA value does not suppress usable content from another seller.

## Catalog URL Trust
- Browser rendering and static previews use the same link and image checks in
  `shared/public-url-safety.mjs`. Site-origin resolution stays separate.
- Seller source URLs, hero images, and gallery images are untrusted catalog
  content even when they originate from a read model.
- Outbound offers require an absolute HTTPS URL without embedded credentials.
- Images require either an absolute HTTPS URL or a local absolute path.
- Rejected URLs are omitted consistently from the UI, product JSON-LD, social
  metadata, and build-time preview HTML.

## Search and Filtering Semantics
- Catalog and suggestion search are slug-centered but can match name and code.
- For canonical products with approved aliases, search text includes seller
  names/codes plus alias slugs/codes so old naming variants can find the
  canonical product.
- Search treats punctuation and other special characters as token separators.
  All tokens in a multi-word query must match in any order.
- The stored `suggestion_title` normalizes the presentation name separately
  from the broader alias and code search text for [suggestion ranking](../api/http-api.md#get-apiv1searchsuggest).
- Suggestion responses may use a reduced field projection, but slug/name/code/price/image/category-tag semantics stay unchanged.
- Category filtering uses normalized tag arrays from supplementary parameters: `category_tags`, `genre_tags`, `game_type_tags`, and `mechanic_tags`.
- Filter metadata and price bounds are served through API metadata endpoints, not from full client-side catalog scans.
- Supported catalog filter dimensions are price, availability, sale state, category tags, player count, playtime, and minimum age.
- Discount filtering requires a [verified price drop](#verified-price-drops).
- The 30-day low filter compares the selected offer with daily checks for the
  same canonical slug, seller and currency from the database date minus 29 days
  through today. It requires two or more observed days, a higher closing price
  and a current price equal to the lowest intraday price. The last day that
  closed at this price must be the last observed day in the window, even
  when the shop skipped recent dates. A source without a selected seller has
  no qualifying offers.
- The first price date across shops determines when a game entered tracking.
  This date is independent of the latest refresh and the game’s release date.
- Availability filters:
  - `available` requires a confirmed in-stock offer with a current price
  - `preorder` matches a pre-order signal from any seller for the slug

## Verified Price Drops

- Compare positive prices for the same seller, source offer, edition and currency.
  Require confirmed stock and a check in the last 48 hours.
- The current price must be at least 5% below the most recent different price. Require that previous amount on two
  distinct Prague dates within 30 days. A drop of 90% or more needs at least
  two checks of the new price. Rejected observations cannot supply evidence.
- The first check at the new price dates the drop. It expires when the
  current check ages out or the second most recent reference day loses its
  last qualifying check. Sort by the unrounded ratio. Round the badge to
  whole percentages, with 99 as the highest label for a positive price.
- The shop's list price is a separate comparison on the seller detail.
  It cannot grant a badge. A 30-day low has its own independent rules.

## Read-Model Expectations
- Runtime catalog/search/filter queries read `catalog_slug_state`, one row per
  canonical slug.
- `catalog_slug_seller_state` remains one row per `canonical slug + seller` and is available for per-seller read-model expansion.
- Product detail history reads `catalog_daily_price_history` for chart points
  and joins seller metadata from `catalog_slug_seller_state`.
- Product detail accepts canonical slugs and approved alias slugs. Responses use
  the canonical slug in `product_name_normalized`.
- Product detail transports seller metadata once and nests that seller's compact
  daily history underneath it. An unknown canonical or alias slug returns 404.
- Seller-level `latest_price`, `previous_price`, `first_price`, and current
  list price remain authoritative even when chart history is bounded.
- Recent discounts are seller-level projections from `catalog_price_drops` joined to `catalog_slug_seller_state`;
  reference and current prices must belong to the same seller.
- Legacy materialized views `catalog_slug_summary` and `catalog_slug_seller_summary` may exist, but they are not the default runtime catalog source.
- Any schema or query change must preserve these invariants.
