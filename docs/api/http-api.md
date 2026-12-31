# HTTP API Contract

Application endpoints use the `/api/v1` base path. Operational endpoints are
served from the root.

## Operational Endpoints

### `GET /health`

Liveness probe. It reports that the HTTP process is running and does not query
external dependencies.

```json
{ "status": "ok" }
```

### `GET /ready`

Readiness probe. It verifies that PostgreSQL accepts a connection. A failure
returns `503` with code `not_ready`.

```json
{ "status": "ready" }
```

### `GET /version`

Returns deployment identity embedded at build time.

```json
{
  "version": "v1.2.3",
  "commit": "abc123def456",
  "built_at": "2026-07-11T20:00:00Z"
}
```

## Validation Rules

Invalid integers, prices, enum values, ranges, overlong queries, product-code
allowlists, and unsupported filter options
return `400 validation_error`. Page sizes above the configured maximum are
capped, including endpoint defaults when `limit` is omitted or blank.
Prices must be finite and non-negative, and `min_price` must not exceed
`max_price`.

Supported values:

- `availability`: `available`, `preorder`
- `categories`: `strategicka`, `rodinna`, `fantasy`, `kooperativni`, `ekonomicka`, `party`, `detske`
- `players`: `1-2`, `2-4`, `4-plus`
- `playtime`: `under-30`, `30-60`, `60-plus`
- `age`: `6`, `8`, `10`, `12`
- `price_movement`: `decreased` or `low_30d`. Both the catalog and its price range use the [same offer rules](../domain/product-model.md#search-and-filtering-semantics).

## Catalog

### `GET /api/v1/catalog`

Returns canonical rows from `catalog_slug_state`.

Query parameters:

- `limit`: default `20`, capped by `API_MAX_PAGE_SIZE`
- `offset`: default `0`, maximum `1000000`
- `availability`, `categories`, `players`, `playtime`, `age`, `price_movement`
- `min_price`, `max_price` in CZK. Either bound restricts results to selected CZK offers.
- `q`: token search against canonical search text and product code
- `product_codes`: optional comma-separated allowlist, capped at 200 values
  and 120 characters per value; filtering happens before totals and pagination
- `sort`: `name` (API default), `recommended`, `discount`, `newest`, `price_asc` or `price_desc`
- `view=cards` selects a lightweight response. Omit it for the complete row.
- `count=exact` (default) includes the filtered total. `count=none` omits both
  `total` and `total_estimate` and returns the same ordered rows, limit and offset.
- `random_seed`: deterministic pseudo-random ordering for small selections; takes
  precedence over `sort`

The card view keeps supplementary parameters, up to one gallery image and
metadata for gameLanguage, minPlayers, maxPlayers, minPlaytime, maxPlaytime
and minAge when present. Source URL, description, search index and first price
are null and price_points is empty. The cache distinguishes both projections.

Recommended order prioritizes exact title or slug and then title prefix when
searching. Within each group, priced in-stock offers lead, followed by other
priced offers and then missing prices. More sellers break ties before name
and slug. Discount order ranks the selected offer by descending verified
price drop and newest order by descending first recorded price date for the slug.
Both put missing values last and use recommendation order to break ties.

Name ordering is stable by product name and canonical slug. Price ordering applies
to the complete filtered result set. Both directions put CZK first, then other
currency codes alphabetically, then unknown currencies. Amounts sort within each
currency. Missing prices come last overall. Name and canonical slug break ties.
Cache keys distinguish sort and count mode. The default query calculates the
exact total with the page. An out-of-range non-zero offset uses a fallback
count query only in exact mode.
Catalog `q` uses the same 120-character limit as search suggestions.
For a confirmed closed retailer the product detail retains seller history
with null `latest_price` and `source_url`. It has no purchasable offer.
Catalog, card and featured rows expose a nullable `discount` object with
`type` (`previous`), `reference` (same currency), `percent` (integer),
`changedAt` and `expiresAt` (timestamps). The `decreased` filter only includes
[verified price drops](../domain/product-model.md#verified-price-drops).
Catalog rows include `seller_count` and nullable `offer_seller`. Pricing and
availability fields use the [selected offer](../domain/product-model.md#current-offer-presentation).
Legacy summary relations return null for both `offer_seller` and `discount`.

```json
{
  "rows": [],
  "total": 0,
  "total_estimate": 0,
  "limit": 20,
  "offset": 0
}
```

### `GET /api/v1/catalog/featured`

Returns `{ "rows": [...] }` with up to 12 distinct random in-stock products
with prices. The optional `product_codes` allowlist uses catalog validation.
Each row contains `product_name_normalized`, `product_name`, `currency_code`,
`availability_label`, `latest_price`, `previous_price`, `list_price_with_vat`,
`hero_image_url`, up to one entry in `category_tags`, `seller_count` and `discount`.

Redis holds up to 100 candidates for five minutes per normalized allowlist.
Concurrent misses share a database load. Without Redis the service samples
the database result directly. Responses use `Cache-Control: no-store` so
each request gets a fresh selection. An empty pool returns an empty array.

### `GET /api/v1/catalog/overview`

Returns live unfiltered catalog counts. `total` is every canonical slug and
`available` counts slugs with a priced in-stock offer.

```json
{
  "total": 22002,
  "available": 17424
}
```

## Search Suggestions

### `GET /api/v1/search/suggest`

`q` values shorter than two characters return an empty list. Queries longer
than 120 characters are rejected. Search tokens are punctuation-insensitive,
diacritic-insensitive, and must all match in any order.

Optional parameters:

- `availability`
- `limit`: default `60`, capped by `API_MAX_PAGE_SIZE`
- `product_codes`: optional validated allowlist with the catalog limits

Each row includes canonical slug, product name/code, current price, currency,
availability, images, `seller_count`, category tags and the optional projected game `language`.
Before limiting results, SQL ranks exact normalized display names and exact
slugs first, then language siblings of the requested slug, then title
prefixes, then other matches including aliases. Within each group it prefers
in-stock products, then more sellers, then ascending name and canonical slug.

```json
{ "rows": [] }
```

## Product Detail

### `GET /api/v1/products/{slug}`

Resolves canonical and approved alias slugs. An unknown slug returns
`404 not_found`.

The compact projection can add `language` and `variants` at the response root.
Each variant has a `slug` and a `language`. Clients can omit the selector
when these fields are absent. See [edition keys](../domain/product-model.md#language-editions).

`history_points` limits the latest seller-day points **per seller**. It defaults
to `0` (full history) and is capped at `5000`. Limiting each seller separately
ensures that one seller cannot displace another from the chart.

Seller presentation metadata is returned once. Compact history points are
nested beneath that seller:

```json
{
  "product_name_normalized": "canonical-slug",
  "sellers": [
    {
      "seller": "tlamagames",
      "product_code": "ABC123",
      "product_name": "Example game",
      "currency_code": "CZK",
      "availability_label": "Skladem",
      "stock_status_label": null,
      "latest_price": 799,
      "previous_price": 899,
      "first_price": 999,
      "list_price_with_vat": 999,
      "source_url": "https://example.test/product",
      "latest_scraped_at": "2026-07-11 15:26:17+02",
      "hero_image_url": "https://example.test/image.jpg",
      "gallery_image_urls": [],
      "short_description": "...",
      "supplementary_parameters": [],
      "metadata": {},
      "history": [
        {
          "price_date": "2026-07-11",
          "price_with_vat": 799,
          "list_price_with_vat": 999,
          "currency_code": "CZK",
          "scraped_at": "2026-07-11 15:26:17+02",
          "snapshot_count": 1
        }
      ]
    }
  ]
}
```

Sellers are ordered with `tlamagames` and `tlamagase` first. History remains
separate for every seller and is never merged into a synthetic series.

The seller detail omits the list-price comparison (null) after 48 hours or when
there is no higher list price. History points retain their own price context.

## Recent Discounts

### `GET /api/v1/discounts/recent`

Returns verified price drops for all eligible sellers in descending order of
the first recorded check at the new price. The `discount` object matches the
catalog contract. A seller can qualify even when another offer wins the card.

- `limit`: default `10`, capped at `100`

```json
{
  "rows": [
    {
      "product_name_normalized": "canonical-slug",
      "seller": "tlamagames",
      "product_code": "ABC123",
      "product_name": "Example game",
      "currency_code": "CZK",
      "current_price": 799,
      "reference_price": 899,
      "discount": {"type":"previous","reference":899,"percent":11,
        "changedAt":"2026-07-11T15:26:17+02:00","expiresAt":"2026-07-13T15:26:17+02:00"},
      "source_url": "https://example.test/product",
      "changed_at": "2026-07-11 15:26:17+02"
    }
  ]
}
```

## Filter Metadata

### `GET /api/v1/meta/filter-options`

Returns the supported filter values and display labels. The API validates
catalog and price-range selections against these same curated values. Raw
category-tag counts are omitted.

### `GET /api/v1/meta/price-range`

Returns `min_price` and `max_price` for selected CZK offers matching the supported
filters. Both are null when no such price exists. Explicit
price parameters are ignored because the endpoint calculates those bounds.

## Errors

```json
{
  "error": "human readable message",
  "code": "stable_machine_code",
  "request_id": "request-correlation-id"
}
```

Current codes:

- `validation_error`
- `not_found`
- `not_ready`
- `timeout`
- `request_canceled`
- `internal_error`

## Caching and Transport

The API sets public `Cache-Control` only after a successful read. Validation
and service errors and suggestion queries shorter than two characters omit
this header. Featured products use `no-store`.

| Public response | Max age (seconds) | Stale while revalidating (seconds) |
| --- | ---: | ---: |
| Catalog and overview | 60 | 120 |
| Search suggestions and recent discounts | 30 | 60 |
| Product detail | 60 | 300 |
| Price range | 120 | 180 |
| Filter options | 600 | 600 |

Server-side Redis keys use the `api-v5` namespace by default. Concurrent misses are coalesced without tying the
shared load to the first caller's cancellation. JSON responses support gzip
compression when requested by the client.

The production nginx boundary limits API traffic to 10 requests per second per
resolved client with a burst of 30. It adds HSTS without `preload`, a
same-origin CSP with HTTPS-only external images, `X-Content-Type-Options`,
`X-Frame-Options`, `Referrer-Policy`, and a restricted Permissions Policy.

The API rejects oversized request headers above `API_MAX_HEADER_BYTES` and
allows only `API_READ_HEADER_TIMEOUT` to receive them. Proxy-provided client IP
headers are trusted only for peers listed in `API_TRUSTED_PROXY_CIDRS`.
