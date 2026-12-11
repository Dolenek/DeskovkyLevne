-- Keep this classifier in sync with shared/availability.mjs.
create or replace function public.catalog_offer_status(label text)
returns text language sql immutable parallel safe as $$
  with normalized as (
    select regexp_replace(
      regexp_replace(normalize(lower(replace(replace(coalesce(label, ''), '&nbsp;', ' '), chr(160), ' ')), NFD),
        U&'[\0300-\036F]', '', 'g'),
      '[[:space:]]+', ' ', 'g'
    ) as value
  )
  select case
    when value ~ 'pre[ -]?order|predobjednav|predprodej' then 'preorder'
    when value ~ 'outofstock|out of stock|neni skladem|neni na sklade|not in stock|nedostup|vyprodan|skladem 0 ks'
      then 'unavailable'
    when value ~ 'instock|in stock|skladem|do kosiku' then 'available'
    else 'unknown'
  end from normalized;
$$;

alter table public.catalog_slug_state
  add column if not exists offer_seller text,
  add column if not exists seller_count integer;

-- Both the incremental refresh and a full rebuild write the same slug row.
-- Keep primary_seller, code and presentation metadata independent of its offer.
create or replace function public.catalog_apply_current_offer()
returns trigger language plpgsql as $$
declare
  offer record;
begin
  select s.*, public.catalog_offer_status(s.availability_label) as offer_status
  into offer
  from public.catalog_slug_seller_state s
  where s.product_name_normalized = new.product_name_normalized
    and s.latest_price is not null
  order by (public.catalog_offer_status(s.availability_label) = 'available') desc,
    (s.currency_code = 'CZK') desc nulls last, s.currency_code collate "C",
    s.latest_price, s.seller collate "C"
  limit 1;

  if new.seller_count is null then
    select count(*) into new.seller_count from public.catalog_slug_seller_state
    where product_name_normalized = new.product_name_normalized;
  end if;
  new.offer_seller := offer.seller;
  new.latest_price := offer.latest_price;
  new.previous_price := offer.previous_price;
  new.first_price := offer.first_price;
  new.list_price_with_vat := offer.list_price_with_vat;
  new.price_movement := coalesce(offer.price_movement, 'unchanged');
  new.is_discounted := coalesce(offer.price_movement = 'decreased', false)
    or coalesce(offer.latest_price < offer.list_price_with_vat, false);
  new.currency_code := offer.currency_code;
  new.source_url := offer.source_url;
  new.latest_scraped_at := offer.latest_scraped_at;
  new.availability_label := offer.availability_label;
  new.stock_status_label := offer.stock_status_label;
  new.availability_status := coalesce(offer.offer_status, 'unknown');
  new.is_available := new.availability_status = 'available';
  return new;
end;
$$;

revoke execute on function public.catalog_offer_status(text),
  public.catalog_apply_current_offer() from public;
do $$
declare
  restricted_role text;
begin
  foreach restricted_role in array array['anon', 'authenticated'] loop
    if exists (select 1 from pg_roles where rolname = restricted_role) then
      execute format('revoke execute on function public.catalog_offer_status(text),
        public.catalog_apply_current_offer() from %I', restricted_role);
    end if;
  end loop;
end;
$$;
grant execute on function public.catalog_offer_status(text),
  public.catalog_apply_current_offer() to tlamasite_maintenance;

drop trigger if exists catalog_current_offer on public.catalog_slug_state;
create trigger catalog_current_offer before insert or update on public.catalog_slug_state
for each row execute function public.catalog_apply_current_offer();

-- Reprice existing slugs, including those outside the incremental refresh window.
update public.catalog_slug_state set updated_at = now();
