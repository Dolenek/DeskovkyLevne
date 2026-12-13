-- Isolated, empty, activated schema only. All synthetic checks roll back.
\set ON_ERROR_STOP on
begin;
set local timezone='Europe/Prague';
do $$ begin
  assert not exists(table offer_history.observation), 'Use an empty test database';
end $$;
select offer_history.prepare_months('2026-03-01','2026-04-01');
create function pg_temp.sample(shop text, code text, amount int, stocked boolean, at_time timestamptz)
returns text language sql as $$
  select offer_history.record_check(jsonb_build_object(
    'seller',shop,'product_code',code,'product_name_original','Example (EN)',
    'product_name_normalized','example','price_with_vat',amount,'currency_code','CZK',
    'availability_label',case when stocked then 'Skladem' else 'Vyprodáno' end,
    'availability_status',case when stocked then 'available' else 'unavailable' end,
    'is_available',stocked,'is_preorder',false,'source_url','https://shop.test/'||code,
    'metadata','{}'::jsonb,'category_tags','[]'::jsonb,'genre_tags','[]'::jsonb,
    'game_type_tags','[]'::jsonb,'mechanic_tags','[]'::jsonb,'ean_codes','[]'::jsonb
  ),at_time,gen_random_uuid())
$$;
select pg_temp.sample('hras','single',900,true,'2026-03-01 09:00+01');
select pg_temp.sample('tlamagames','old',1299,true,'2026-03-28 23:00+01');
select pg_temp.sample('tlamagames','new',1339,false,'2026-03-30 00:00+02');
select public.refresh_catalog_daily_price_history(null);
select public.refresh_catalog_state_incremental(null);
do $$ begin
  assert exists(select from public.catalog_slug_seller_state where seller='tlamagames'
    and product_code='old' and latest_scraped_at='2026-03-28 23:00+01'),
    'Exactly 24 elapsed hours across the clock change is still eligible';
end $$;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select pg_temp.sample('tlamagames','new',1339,false,'2026-03-30 00:00:01+02');
select public.refresh_catalog_daily_price_history('2026-03-30');
select public.refresh_catalog_state_incremental('2026-03-30');
do $$ begin
  assert exists(select from public.catalog_slug_seller_state where seller='tlamagames'
    and product_code='new' and latest_price=1339 and latest_scraped_at='2026-03-30 00:00:01+02'
    and source_url='https://shop.test/new'), 'A stale in-stock price cannot win';
  assert exists(select from public.catalog_slug_seller_state where seller='hras'
    and product_code='single' and latest_price=900), 'Freshness must be scoped by seller';
  assert exists(select from offer_history.day where seller='tlamagames'
    and price_date='2026-03-28' and closing_price=1299), 'Prior prices must remain visible';
end $$;
create temporary table expected as select seller,product_code,latest_price,latest_scraped_at
  from public.catalog_slug_seller_state;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select public.refresh_catalog_daily_price_history(null);
select public.refresh_catalog_state_incremental(null);
do $$ begin
  assert (select count(*)=2 from public.catalog_slug_seller_state);
  assert not exists(table expected except select seller,product_code,latest_price,latest_scraped_at
    from public.catalog_slug_seller_state), 'Full and incremental results differ';
end $$;
rollback;
