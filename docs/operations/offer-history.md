# Offer history storage and rollout

The compact writer is opt-in. The site owns the PostgreSQL routines under
`infra/db/history/`. The scraper supplies the product, check time and retry UUID.
Use a direct session, not a transaction pool, for migrations and exports.

## Storage

- `offer_history.boundary` stores the first and latest actual payload per run of
  identical observations. A singleton has only one copy. Months follow the
  first observation in Europe/Prague. A moving tail stays in that partition.
- `head` serializes the current position for each seller and code with a
  transaction advisory lock. Older observations are rejected. A repeated
  request UUID returns `retry` without appending another receipt.
- `observation` stores check time, source, price, currency and availability.
  `source_offer` keeps the scraped slug and language evidence. Only the derived
  `route` mapping changes during alias resolution.
- When a code moves between two known source names, the refresh queue
  includes each affected slug once, including a shared approved alias.
  Only a single-code seller series can supplement the selected offer's
  timestamp with a check from the daily archive.
- `day` projects seller-day chart rows. `prior_day` references the original daily
  table. Unambiguous older checks supplement the evidence from snapshots.
  Ambiguous aggregates remain archived. Missing full copies stay missing.

## Rehearsal and staging

1. If independent recovery media are requested, use a separate disk. Export the application schema and mutable catalog
   tables with pg_dump in custom format. Exclude unrelated applications and
   raw table data when backing up raw rows with the separate exporter. Include
   the snapshot table definitions, partitions, sequence and privileges.
2. For optional chunked exports run `python infra/db/history/backup.py <private-directory>` with Python 3.11+
   and libpq credentials in the environment. The resumable exporter assumes
   append-only sources and freezes the maximum ID per table. Rerunning against
   the same directory checks completed chunks and resumes missing chunks.
   Archive the late delta separately with the writer paused. Independent chunks
   are not an atomic database snapshot.
3. To verify an export, install the source roles, unaccent and pg_trgm.
   Restore the application pre-data, import the validated COPY streams using
   their recorded columns and explicit IDs, then restore mutable data and
   post-data. Check sequence position, permissions, source counts, latest
   timestamps and seller-level projections. Never use a partial archive for
   cutover. Check free space, WAL volume, I/O wait and backup hashes.
   The companion `restore.py <private-directory> --verify-first 2` tests the
   first two chunks with rollback on 127.0.0.1 port 54947. With `--follow`,
   it validates each arriving chunk in a temporary table and stops after one
   hour without a checkpoint. This tests the stream and types only. Without
   either option, use a fresh, empty local target. Each chunk commits separately.
4. Apply the numbered scripts in order with psql stop-on-error in a single
   transaction. Use `-f` for each file so `05-routing.sql` can include the
   adjacent `winner.sql`. Run `tests/sql/offer-history.sql` on an isolated empty fixture
   schema. Its transaction rolls back. The separate `audit.sql` and
   `legacy-coverage.sql` are read-only and can run before installation.
5. On the rehearsal copy run `select offer_history.stage_batches()` followed by
   `select offer_history.copy_batch(8)` until zero. Commit each call. Check
   pending entries in `batches`, space and write latency between batches.
   A repeated stage picks up newly appended rows.
6. Run `verify-boundaries.sql` before compact ingestion. It compares all
   endpoint fields with the original observations, one seller code at a
   time. Reconcile all narrow receipts by ID, seller, code, timestamp,
   currency, price and list price. Compare counts and bytes with
   `measure.sql`. First test without language
   splitting. Then enable `offer_history.control.variants` and compare the
   variant projection separately. Reconcile every unexplained difference.
   The source grouping is seller and code, even across month boundaries.

## Activation and recovery

The in-place workflow keeps original data on the same host. It cannot
protect against disk failure. Run the synthetic fixture in a separate
PostgreSQL instance using the same DDL. Keep the primary writer active
during the private backfill. Do not copy production data into the test cluster.
Pause the old writer and refresh jobs. Re-stage the final delta, verify that
the maximum source ID is below the next sequence value and check coverage.
In separate transactions run the following against the private read models.
The first two calls produce the original family grouping. Compare results,
then repeat with language routing enabled. New assignments invalidate all
sibling links. Never expose staging schemas in PostgREST.

```sql
select offer_history.refresh_days(null,null);
select offer_stage.refresh_catalog_state_incremental(null);
update offer_history.control set variants=true;
select offer_history.refresh_days(current_date,current_date);
select offer_stage.refresh_catalog_state_incremental(current_timestamp);
```

Check every original URL, all seller assignments and price differences.
Make sure the active scraper is paused and no extra source rows have arrived.
After the read models reconcile, run `select offer_history.activate()` as the
migration owner in a transaction with a short lock timeout. Confirm the
original read models have moved to `offer_previous`, the public catalog view
resolves the new rows, roles retain their read privileges and the daily name
is a read view. Commit only after verifying these invariants. Launch the
compatible scraper with `COMPACT_OFFER_HISTORY=true`. No original raw
rows are retired by this switch.

Run a new site build for sitemap and previews and rotate the Redis namespace.
Check readiness and both languages of a known game. Compare seller counts,
observations, retry counts, new periods, unknown languages, refresh latency and
storage after two complete runs. Do not mix writers.

Before commit use transaction rollback. After commit stop compact ingestion,
retain all receipts and boundaries, and reconcile new observations before
switching the original tables from `offer_previous` back into public. Restore
the catalog refresh functions, view references, permissions and sequence
position before resuming the old writer. Never point it at the daily view.

## Closed retailers

After activation, run `infra/db/history/retired-sellers.sql` between refreshes.
It excludes Deskotéka from live pricing, stock and order links. The seller row,
historical observations, graphs and last real check time remain available.
Register a confirmed closure in the trigger condition and the refresh scope
together. A temporary fetch failure never qualifies as a closure.

## Legacy dependencies

Retiring any original data requires separate explicit approval. After
activation and a successful `legacy-coverage.sql` audit, the optional
`legacy-switch.sql` runs once as the legacy owner with permission to assume
the partitioned table owner's role. Keep raw writes paused. The transaction
builds the three compatibility materialized views from the current catalog
and checks column types, indexes and cardinality before publishing them.
It moves the original views intact to `offer_previous`. Refresh the public
compatibility views explicitly if using them for operational fallback.
`product_catalog_index` keeps one current winner per code for old clients.
Use the seller state for charts.

The legacy identity retains its own sequence under
`product_price_snapshots_legacy_id_seq`. A separate sequence owned by the
partitioned table takes the conventional name and all raw defaults. Compact
checks use `offer_history.receipt_id`. Reconcile high-water marks again
before resuming either old writer. To undo the view swap, move the public
compatibility views back to `offer_compat` and the originals back to
`public` in one transaction. The independent raw sequence can remain.
Retained original views still reference the legacy table. Any proposed
retirement must explicitly account for those dependencies.
