\set ON_ERROR_STOP on
begin;
set local timezone='Europe/Prague';
set local lock_timeout='3s';
set local statement_timeout='8min';
set local jit=off;
set local work_mem='64MB';
select pg_advisory_xact_lock(hashtext('offer_history.refresh'));
do $$ begin
  if not exists(select from offer_history.control where active) or exists(select from offer_history.dirty)
  then raise exception 'Run between compact refreshes'; end if;
end $$;
\ir quarantine.sql
\ir discounts.sql
\ir projection.sql
select reason,count(*) from offer_history.rejected_price group by reason;
insert into offer_history.dirty(slug)
  select distinct r.slug from offer_history.rejected_price x join offer_history.observation o on o.id=x.receipt
    join offer_history.route r using(offer_id) on conflict do nothing;
set local role tlamasite_maintenance;
select offer_history.refresh_days(current_date,current_date);
insert into offer_history.dirty(slug)
  select distinct product_name_normalized from public.catalog_slug_seller_state s
  join offer_history.list_cutoff c on s.seller=c.shop
  where s.latest_scraped_at<c.reliable_from and s.list_price_with_vat is not null on conflict do nothing;
select public.refresh_catalog_state_incremental('infinity');
reset role;
analyze offer_history.price_drop;

do $$ begin
  if exists(select from offer_history.dirty)
    or exists(select from public.catalog_slug_seller_state where seller='hras'
      and metadata->'shoptet'->>'pageType'='category')
    or exists(select from public.catalog_slug_seller_state
      where metadata->>'priceReview' is not null and latest_price is not null)
    or exists(select from public.catalog_price_drops where drop_amount<=0 or drop_ratio<0.05)
    or exists(select from public.catalog_slug_state where offer_seller='deskoteka')
  then raise exception 'Invalid catalog after price review'; end if;
end $$;
select count(*) seller_drops,max(drop_ratio) largest_drop from public.catalog_price_drops;

-- Take the public view lock only at publication.
create or replace view public.catalog_daily_price_history as
select canonical_product_id,product_name_normalized,seller,price_date,currency_code,
  opening_price,closing_price,min_price,max_price,
  case when last_scraped_at<c.reliable_from then null else list_price_with_vat end as list_price_with_vat,
  availability_status,is_available,is_preorder,snapshot_count,first_scraped_at,last_scraped_at,updated_at
from offer_history.day d left join offer_history.list_cutoff c on c.shop=d.seller;
commit;
