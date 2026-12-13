-- Apply after compact activation, between refreshes. Historical observations,
-- product details, slugs and charts remain available for closed retailers.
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

create or replace function offer_history.hide_closed_offer() returns trigger
language plpgsql as $$
begin
  new.availability_label:='Nedostupné (obchod ukončil provoz)';
  new.availability_status:='unavailable';
  new.stock_status_label:=null;
  new.is_available:=false;
  new.is_preorder:=false;
  new.latest_price:=null;
  new.list_price_with_vat:=null;
  new.source_url:=null;
  new.is_discounted:=false;
  new.price_movement:='unchanged';
  return new;
end $$;
revoke all on function offer_history.hide_closed_offer() from public,anon,authenticated;
grant execute on function offer_history.hide_closed_offer() to tlamasite_maintenance;

-- Check the seller ID before calling the trigger on normal catalog refreshes.
create or replace trigger closed_offer before insert or update on public.catalog_slug_seller_state
  for each row when (new.seller in ('deskoteka'))
  execute function offer_history.hide_closed_offer();

insert into offer_history.dirty(slug)
  select distinct product_name_normalized from public.catalog_slug_seller_state
  where seller='deskoteka' on conflict do nothing;
select public.refresh_catalog_state_incremental(current_timestamp);
do $$ begin
  if exists(select from public.catalog_slug_seller_state where seller='deskoteka'
      and (is_available or is_preorder or latest_price is not null or source_url is not null))
     or exists(select from public.catalog_slug_state where offer_seller='deskoteka')
     or exists(select from offer_history.dirty)
  then raise exception 'Closed retailer still has live offers'; end if;
end $$;
commit;
