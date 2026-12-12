-- Run only in an isolated database with the snapshot fixture schema.
begin;
insert into public.canonical_products (canonical_product_id) values ('fixture-game');
insert into public.canonical_product_aliases
  (canonical_product_id, product_name_normalized, seller, product_code)
values ('fixture-game', 'fixture-edition', null, null),
       ('fixture-game', null, 'code-shop', 'X1');

insert into public.product_price_snapshots
  (seller, product_code, product_name_normalized, product_name_original,
   price_with_vat, currency_code, availability_label, scraped_at)
values
  ('tlamagames', 'AA', 'fixture-game', 'Original', 150, 'CZK', 'Skladem', '2026-01-01'),
  ('code-shop', 'X1', 'fixture-old', 'Old', 140, 'CZK', 'Skladem', '2026-01-02'),
  ('code-shop', 'X1', 'fixture-renamed', 'New', 100, 'CZK', 'Skladem', '2026-01-03'),
  ('independent', 'ZZ', 'fixture-old', 'Other', 200, 'CZK', 'Skladem', '2026-01-01'),
  ('edition-shop', 'BB', 'fixture-edition', 'Edition', 125, 'CZK', 'Skladem', '2026-01-10');

set local role tlamasite_maintenance;
select public.refresh_catalog_state_incremental(null);
create temporary table expected_sellers as
  select product_name_normalized, seller, latest_price, previous_price, first_price, price_points
  from public.catalog_slug_seller_state where product_name_normalized like 'fixture-%';
-- Refresh staging tables normally disappear at commit.
drop table pg_temp.tmp_changed_slugs, pg_temp.tmp_changed_source_slugs,
           pg_temp.tmp_seller_state_delta, pg_temp.tmp_slug_state_delta;
select public.refresh_catalog_state_incremental('2026-01-09');

do $$
begin
  if not exists (
    select from public.catalog_slug_state
    where product_name_normalized = 'fixture-game' and seller_count = 3
      and primary_seller = 'tlamagames' and offer_seller = 'code-shop' and latest_price = 100
  ) then raise exception 'Lost seller, presentation or best offer'; end if;
  if not exists (
    select from public.catalog_slug_state
    where product_name_normalized = 'fixture-old' and seller_count = 1 and latest_price = 200
  ) then raise exception 'Code match removed independent product'; end if;
  if exists (
    with actual as (
      select product_name_normalized, seller, latest_price, previous_price, first_price, price_points
      from public.catalog_slug_seller_state where product_name_normalized like 'fixture-%'
    )
    (table expected_sellers except table actual) union all (table actual except table expected_sellers)
  ) then raise exception 'Incremental and full seller states differ'; end if;
end;
$$;
rollback;
