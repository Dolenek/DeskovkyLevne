-- Isolated restored schema only. All fixture changes are rolled back.
\set ON_ERROR_STOP on
begin;
set local timezone='Europe/Prague';
select offer_history.prepare_months('2026-01-01','2026-05-01');
insert into public.product_price_snapshots
 (seller,product_code,product_name_normalized,product_name_original,price_with_vat,
 currency_code,source_url,scraped_at,metadata,availability_label,is_available)
select 'tlamagames','1','catan','Catan CZ',1000,'CZK','https://shop.test/1',
  '2026-01-01 10:00'::timestamptz+d*interval '1 day',
  jsonb_build_object('discovery',jsonb_build_object('index',d)),'Skladem',true
from generate_series(0,89) d;
select offer_history.stage_batches();
select offer_history.copy_batch();
select offer_history.stage_batches();
select offer_history.copy_batch();
do $$ begin
  assert (select count(*)=2 from offer_history.boundary), '90 days should keep two copies';
  assert (select count(*)=90 from offer_history.observation), 'lost daily check';
end $$;

update offer_history.control set variants=true;
select offer_history.refresh_days(null,null);
select offer_stage.refresh_catalog_state_incremental(null);
do $$ begin
  assert (select count(*)=1 from offer_stage.catalog_slug_state);
  assert (select count(*)=0 from public.catalog_slug_state);
  assert (select count(*)=0 from public.catalog_daily_price_history);
end $$;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select offer_history.activate();
do $$ begin
  assert (select count(*)=1 from public.catalog_slug_state);
  assert (select count(*)=0 from offer_previous.catalog_slug_state);
  assert (select count(*)=0 from offer_previous.catalog_daily_price_history);
  assert not has_table_privilege('tlamasite_api','offer_history.observation','select');
  assert not has_schema_privilege('anon','offer_previous','usage');
  assert has_table_privilege('tlamasite_api','public.catalog_daily_price_history','select');
end $$;
create function pg_temp.check_offer(code text,name text,amount int,checked timestamptz,token uuid)
returns text language sql as $$
  select offer_history.record_check(to_jsonb(p)||jsonb_build_object(
    'product_code',code,'product_name_original',name,'price_with_vat',amount,
    'short_description','New description','availability_status','available'), checked,token)
  from public.product_price_snapshots p limit 1
$$;
select pg_temp.check_offer('1','Catan CZ',1000,'2026-04-01 09:00',gen_random_uuid());
select pg_temp.check_offer('1','Catan CZ',899,'2026-04-01 10:00','11111111-1111-1111-1111-111111111111');
select pg_temp.check_offer('1','Catan CZ',899,'2026-04-01 10:00','11111111-1111-1111-1111-111111111111');
select pg_temp.check_offer('1','Catan CZ',1000,'2026-04-01 11:00',gen_random_uuid());
select pg_temp.check_offer('2','Catan (EN)',1299,'2026-04-01 10:00',gen_random_uuid());
select pg_temp.check_offer('3','Catan - EN',1339,'2026-04-01 11:00',gen_random_uuid());
select pg_temp.check_offer('3','Catan - EN',1339,'2026-04-01 12:00',gen_random_uuid());
select pg_temp.check_offer('3','Catan - EN',1339,'2026-04-01 13:00',gen_random_uuid());
select public.refresh_catalog_daily_price_history(null);
select public.refresh_catalog_state_incremental(null);
do $$ begin
  assert (select count(*)=8 from offer_history.boundary),'wrong boundaries';
  assert (select (snapshot).scraped_at='2026-04-01 13:00'::timestamptz
          from offer_history.boundary where product_code='3' and is_last);
  assert (select count(*)=91 from offer_history.day where canonical_product_id='catan');
  assert (select snapshot_count=3 and opening_price=1000 and min_price=899 and max_price=1000
    and closing_price=1000 from offer_history.day where canonical_product_id='catan' and price_date='2026-04-01');
  assert (select latest_price=1299 from catalog_slug_state where product_name_normalized='catan-en');
  assert (select latest_scraped_at='2026-04-01 10:00'::timestamptz from catalog_slug_seller_state
    where product_name_normalized='catan-en' and seller='tlamagames'),
    'A newer check of a losing code cannot verify the selected offer';
  assert (select previous_price=899 from catalog_slug_state where product_name_normalized='catan');
  assert (select closing_price=1299 from offer_history.day where canonical_product_id='catan-en');
  assert (select jsonb_array_length(choices)=2 from offer_history.variants where slug='catan');
  assert (select metadata->>'gameLanguage'='en' and jsonb_array_length(metadata->'languageVariants')=2
          from catalog_slug_seller_state where product_name_normalized='catan-en');
  assert offer_history.language_of('[{"label":"Jazyk webu","value":"cs"}]','Catan')='und';
  assert offer_history.language_of('[{"label":"Jazyk hry","value":"anglický, český"}]','Catan')='cs-en';
  assert offer_history.language_of('[{"label":"Jazyk hry","value":"bez textu"}]','Catan')='zxx';
end $$;
create temp table expected as select product_name_normalized,latest_price,previous_price from catalog_slug_state;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select public.refresh_catalog_daily_price_history('2026-04-01');
select public.refresh_catalog_state_incremental('2026-04-01');
do $$ begin
  assert not exists(table expected except select product_name_normalized,latest_price,previous_price from catalog_slug_state);
  assert not exists(select product_name_normalized,latest_price,previous_price from catalog_slug_state except table expected);
  assert (select count(*)=92 from offer_history.day);
end $$;
drop table pg_temp.resolved_routes,pg_temp.refresh_scope;
insert into canonical_products(canonical_product_id) values ('catan-alt');
insert into canonical_product_aliases(seller,product_code,canonical_product_id)
values('tlamagames','1','catan-alt');
select public.rebuild_catalog_daily_price_history_for_canonical_product('catan-alt');
do $$ begin
  assert (select count(*)=91 from offer_history.day where canonical_product_id='catan-alt');
end $$;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select offer_history.record_check(to_jsonb(p)||jsonb_build_object(
    'product_code','2','product_name_original','New edition (EN)',
    'product_name_normalized','new-edition'), '2026-04-02 10:00', gen_random_uuid())
from public.product_price_snapshots p limit 1;
select pg_temp.check_offer('3','Catan - EN',1339,'2026-04-02 11:00',gen_random_uuid());
select public.refresh_catalog_daily_price_history('2026-04-02');
select public.refresh_catalog_state_incremental('2026-04-02');
do $$ begin
  assert exists(select from catalog_slug_state where product_name_normalized='new-edition');
  assert (select closing_price=1339 from offer_history.day
    where canonical_product_id='catan' and price_date='2026-04-02');
  assert (select product_code='3' and latest_price=1339 and latest_scraped_at='2026-04-02 11:00'::timestamptz
    from catalog_slug_seller_state where product_name_normalized='catan' and seller='tlamagames'),
    'A 25-hour-old cheaper code must yield to the newly checked code';
  assert exists(select from catalog_slug_state where product_name_normalized='catan' and latest_price=1339);
  assert (select count(*)=90 from product_price_snapshots);
end $$;
drop table pg_temp.tmp_changed_slugs,pg_temp.tmp_changed_source_slugs,
 pg_temp.tmp_seller_state_delta,pg_temp.tmp_slug_state_delta,pg_temp.resolved_routes,pg_temp.refresh_scope;
select offer_history.record_check(to_jsonb(p)||jsonb_build_object(
    'product_code','1','product_name_normalized','catan-alt','price_with_vat',1199),
    '2026-04-01 14:00',gen_random_uuid())
from public.product_price_snapshots p limit 1;
select public.refresh_catalog_daily_price_history('2026-04-01');
select public.refresh_catalog_state_incremental('2026-04-01');
do $$ begin
  assert (select latest_price=1199 from catalog_slug_state where product_name_normalized='catan-alt'),
    'A cheaper obsolete alias must not compete with the same offer';
  assert (select snapshot_count=4 and closing_price=1199 and min_price=899
    from offer_history.day where canonical_product_id='catan-alt' and price_date='2026-04-01');
end $$;
-- Both aliases have routes now. Returning to the first must enqueue the slug once.
select pg_temp.check_offer('1','Catan CZ',1199,'2026-04-02 14:00',gen_random_uuid());
do $$ begin
  assert (select count(*)=1 from offer_history.dirty where slug='catan-alt');
  assert (select checked_at='2026-04-02 14:00'::timestamptz from offer_history.head
    where seller='tlamagames' and product_code='1');
end $$;
rollback;
