-- Run between scraper batches on the active compact catalog.
\set ON_ERROR_STOP on
begin;
set local lock_timeout='3s';
set local statement_timeout='5min';
set local jit=off;
set local work_mem='64MB';
select pg_advisory_xact_lock(hashtext('offer_history.refresh'));
do $$ begin
  if not exists(select from offer_history.control where active)
     or exists(select from offer_history.dirty)
  then raise exception 'Expected an active catalog without pending route changes'; end if;
end $$;

create temporary table prior_selection on commit drop as
  select slug,seller,latest_id from offer_history.winner;
\ir winner.sql
create temporary table changed_selection on commit drop as
  select slug,seller,w.product_code,w.checked_at
  from offer_history.winner w full join prior_selection p using(slug,seller)
  where w.latest_id is distinct from p.latest_id;
do $$ begin
  if exists(select from changed_selection where product_code is null)
  then raise exception 'Offer selection lost a seller'; end if;
end $$;
select seller,count(*) as changed_offers from changed_selection group by seller order by seller;
insert into offer_history.dirty(slug) select distinct slug from changed_selection;
select public.refresh_catalog_state_incremental('infinity') where exists(table changed_selection);
do $$ begin
  if exists(select from offer_history.dirty) or exists(
    select from changed_selection w left join public.catalog_slug_seller_state s
      on s.product_name_normalized=w.slug and s.seller=w.seller
    where s.product_code is distinct from w.product_code or s.latest_scraped_at is distinct from w.checked_at
  ) then raise exception 'Updated offers do not match the catalog'; end if;
end $$;
commit;
