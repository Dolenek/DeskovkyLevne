# Data Refresh Runbook

## Why Refresh Is Needed
The [compact offer history](offer-history.md) deployment replaces the daily
source with offer receipts. Use the same refresh order in both modes.
Complete both calls after alias changes so variant links and seller winners
are rebuilt together.

Catalog/search/metadata API reads from incremental state tables:
- `catalog_slug_state`
- `catalog_slug_seller_state`

Product detail, the 30-day low filter and newest-first ordering read
`catalog_daily_price_history`. After snapshot
ingestion, daily history and catalog state must be refreshed to expose current
data through API.

Approved product aliases are stored in:
- `canonical_products`
- `canonical_product_aliases`

Alias suggestions are stored in `canonical_product_alias_candidates`. Candidate
rows are advisory and do not change runtime identity until reviewed.

## Price Review

Run `psql -X -v ON_ERROR_STOP=1 -f infra/db/history/quality/install.sql` as
the migration owner between scraper runs on the active compact catalog.
Back up schema, routes, original families, dirty queue, daily and catalog tables.
The installation takes the refresh lock, records rejected receipt IDs and
list-price cutoffs, recalculates affected days and checks the catalog in one
transaction. The owner needs SET ROLE for `tlamasite_maintenance`.
To rehearse, replace the final commit with rollback in a copy of the script
in the same directory. Check `tests/sql/price-drops.sql` on an isolated fixture.

The source receipts and prior daily archive are immutable for this operation.
Review `offer_history.rejected_price` by reason. When correcting a decision,
reconcile any matching exclusion from `accepted_prior`, enqueue the affected
routes in `offer_history.dirty`, then rebuild daily and catalog projections.
For a release rollback keep the additive projection in place. Restoring the
previous database definitions and derived rows requires the matching backup
and replay of subsequent checks with both writers and refresh jobs paused.

Every compact catalog refresh replaces seller-level discount evidence and
returns `price_alerts` for extreme changes. Inspect the scraper's
`[price-quality]` warnings. Read the time-filtered `public.catalog_price_drops`
view for badges. Historical `is_discounted` flags do not encode expiration.

## Refresh Command (Canonical)
- Refresh daily history first, then incremental catalog state:
```sql
set role tlamasite_maintenance;
select public.refresh_catalog_daily_price_history(now() - interval '48 hours');
select public.refresh_catalog_state_incremental(now() - interval '48 hours');
reset role;
```
- Runtime uses `API_CATALOG_SUMMARY_RELATION=public.catalog_slug_state`.
- The window identifies changed canonical products. Seller state uses their
  entire history across canonical slugs, alias slugs, and approved seller/code
  matches. Only full refreshes remove obsolete source slugs globally.

## Catalog Source Cutover
Apply the [catalog migrations](build-and-deploy.md#sql-operations-used-in-deploymentcutover)
outside ingestion jobs. The source migration checks the existing refresh
definition and stops on an incompatible body. Do not bypass this guard.
After migration, run this once to restore any previously omitted sellers.

```sql
set role tlamasite_maintenance;
select public.refresh_catalog_state_incremental(null);
reset role;
```

Verify seller counts and selected offers, then rotate the API cache namespace.
The deployment agent does not run this SQL.

## Current offer selection in compact mode

The [per-seller freshness window](../domain/product-model.md#language-editions)
uses successful observations. Both full and incremental refreshes read
`offer_history.winner`. Wall-clock time alone never requires a refresh.

On an active compact installation, run
`psql -X -v ON_ERROR_STOP=1 -f infra/db/history/fresh-offers.sql` as the
migration owner between scrape batches with an empty route queue. The script
locks refreshes, replaces the view and refreshes only slugs whose selected
receipt changed. It checks each resulting seller code and verification time
before commit. A repeat with identical input has no work. Daily rows and
observations stay untouched. Verify prices, source URLs and timestamps through
the product API after cache expiry. For rollback, apply the same script with
the previous winner definition in the adjacent `winner.sql`.

Run `tests/sql/offer-freshness.sql` only on an empty isolated active schema.
It checks the cutoff across a daylight saving transition, independent seller
selection, retained history and consistency between refresh modes.

## Alias Review Workflow
- Refresh pending alias suggestions:
```sql
set role tlamasite_maintenance;
select public.refresh_canonical_product_alias_candidates(5000);
reset role;
```
- Review `canonical_product_alias_candidates` manually. Prefer candidates with
  `match_rule = 'same_seller_product_code'`; treat shared-EAN candidates as
  evidence for review, not proof.
- After approving aliases into `canonical_product_aliases`, rebuild affected
  daily history and catalog state:
```sql
set role tlamasite_maintenance;
select public.rebuild_catalog_daily_price_history_for_canonical_product('canonical-slug');
select public.refresh_catalog_state_incremental(null);
reset role;
```
- Use the full catalog-state refresh after alias changes because aliases can
  remove stale raw-slug rows even when no recent snapshot changed.
- Slug-only aliases are resolved only by `product_name_normalized`; they never
  participate in the seller/product-code lookup branch.
- Catalog-state writes apply field-level presentation fallback through
  `catalog_presentation_fallback`. The independent `catalog_current_offer`
  trigger reads the updated seller state for the [selected offer](../domain/product-model.md#current-offer-presentation).
  Keep `catalog_offer_status` aligned with `shared/availability.mjs`.

## Materialized View Fallback
- Legacy fallback views can be refreshed with a non-blocking sequence
  (autocommit, one statement at a time):
```sql
refresh materialized view concurrently public.catalog_slug_seller_summary;
refresh materialized view concurrently public.catalog_slug_summary;
-- After the optional legacy switch, if serving code-only compatibility reads
refresh materialized view concurrently public.product_catalog_index;
```
- Canonical SQL file: `infra/rewrite/sql/refresh-catalog-aggregates-concurrently.sql`

## Operational Guidance
- Trigger refresh after each ingestion batch or on a fixed schedule.
- Run catalog refresh and alias-maintenance SQL only after explicitly switching
  to `tlamasite_maintenance`; anonymous Data API clients cannot execute it.
- Serialize refresh jobs; do not overlap refresh runs.
- If refresh fails, keep previous materialized data and retry in next cycle.
- Do not use full rebuild helper functions for routine refresh when concurrent refresh is available.

## Verification
- Run `npm run test:unit` before deployment. Its SQL contract tests protect
  canonical/seller keys, daily-history time bounds, and the declared privilege
  split, but they do not execute migrations or PostgreSQL authorization checks.
- Run `infra/rewrite/sql/verify-security-privileges.sql` after deploying the
  security migration and confirm that each expected-zero query is empty.
- In an isolated migrated test database, run `tests/sql/catalog-current-offer.sql`
  with stop-on-error. The fixture rolls back its writes.
- Run `tests/sql/catalog-refresh-sources.sql` with stop-on-error against an
  isolated database with a writable snapshot fixture table. It compares a full
  and incremental refresh in one rolled-back transaction. Set
  `TEST_CATALOG_DATABASE_URL` to an isolated migrated database and run
  `go test ./internal/catalog -count=1` from `apps/api-go` to exercise ranking,
  currency filters, bounds and pagination against a temporary catalog.
- To measure uncached catalog reads, use the same test variable with an
  isolated, populated catalog that includes in-stock CZK 30-day lows. From `apps/api-go`,
  run `go test ./internal/catalog -run '^$' -bench '^BenchmarkCatalog(Pages|PriceRange)$' -count=5`.
  The benchmarks open read-only sessions and measure the grid, price ordering,
  homepage collections and price bounds. Keep the fixture and database settings fixed
  between runs.
- Compare `catalog_slug_state.latest_scraped_at`, price and currency with the
  row for `offer_seller`. Use `updated_at` for the catalog write time.
- Check that repeated featured requests return distinct slugs per response
  and reuse the Redis pool in API cache logs when Redis is enabled.
- Spot-check `catalog_daily_price_history.price_date` for a recently checked slug.
- Spot-check `GET /api/v1/products/{slug}` and verify every seller has its own
  `history` array containing `price_date` and `snapshot_count`.
- For approved aliases, spot-check the alias slug and canonical slug. Both
  should return the same seller set, and returned `product_name_normalized`
  should be the canonical slug.
- Confirm `GET /ready` returns `200` after refresh operations complete.
