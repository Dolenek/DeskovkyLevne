-- Additive, private storage. No writer or reader changes until activation.
create schema if not exists offer_history;
revoke all on schema offer_history from public, anon, authenticated;
grant usage on schema offer_history to tlamasite_maintenance;
set search_path = offer_history, public;
alter default privileges in schema offer_history revoke execute on functions from public;

create table if not exists payload (like public.product_price_snapshots);
create table if not exists boundary (
  seller text not null, product_code text not null,
  started_at timestamptz not null, start_id bigint not null,
  is_last boolean not null, snapshot payload not null,
  primary key (seller,product_code,started_at,start_id,is_last)
) partition by range(started_at);

create or replace function prepare_months(first_month date, last_month date)
returns void language plpgsql set timezone='Europe/Prague' as $$
declare month_start date;
begin
  perform pg_advisory_xact_lock(hashtext('offer_history.months'));
  for month_start in select generate_series(date_trunc('month',first_month),
      date_trunc('month',last_month),interval '1 month')::date loop
    if to_regclass('offer_history.boundary_'||to_char(month_start,'YYYY_MM')) is null then
      execute format('create table offer_history.%I partition of offer_history.boundary
         for values from (%L) to (%L)', 'boundary_'||to_char(month_start,'YYYY_MM'),
         month_start, (month_start+interval '1 month')::date);
    end if;
  end loop;
end $$;

select prepare_months(coalesce((select min(scraped_at)::date from public.product_price_snapshots),
    current_date), (current_date+interval '3 months')::date);

create table if not exists source_offer (
  offer_id bigint generated always as identity primary key,
  seller text not null, product_code text not null, raw_slug text not null,
  language_key text not null, evidence text not null,
  unique (seller,product_code,raw_slug,language_key)
);

-- A receipt contains no text, pictures or large product metadata.
create table if not exists observation (
  id bigint primary key, request_id uuid, offer_id bigint not null references source_offer,
  checked_at timestamptz not null, price numeric not null, list_price numeric,
  currency char(3) not null, availability text not null, available boolean not null,
  preorder boolean not null
);
create unique index if not exists receipt_key on observation(request_id) where request_id is not null;
create index if not exists offer_time on observation(offer_id,checked_at desc,id desc);
create index if not exists check_time on observation using brin(checked_at);

create table if not exists route (
  offer_id bigint primary key references source_offer,
  family text not null, slug text not null, language_key text not null,
  changed_at timestamptz not null default clock_timestamp()
);
create index if not exists route_slug on route(slug);
create index if not exists route_family on route(family);
create table if not exists control (
  singleton boolean primary key default true check(singleton),
  active boolean not null default false, variants boolean not null default false
);
insert into control default values on conflict do nothing;

create or replace function same_product(a payload,b payload)
returns boolean language sql immutable strict as $$
  select row(a.product_guid, a.product_name_original, a.product_name_normalized, a.price_with_vat,
      a.list_price_with_vat, a.currency_code, a.availability_label, a.stock_status_label,
      a.boardgamegeek_rating, a.source_url, a.hero_image_url, a.gallery_image_urls,
      a.short_description, a.supplementary_parameters, a.category_tags, a.genre_tags,
      a.game_type_tags, a.mechanic_tags, a.availability_status, a.is_available, a.is_preorder,
      a.min_age, a.min_players, a.max_players, a.min_playtime_minutes, a.max_playtime_minutes,
      a.ean_codes, a.manufacturer, a.metadata - 'priceMovement' - 'discovery')
    is not distinct from
    row(b.product_guid, b.product_name_original, b.product_name_normalized, b.price_with_vat,
      b.list_price_with_vat, b.currency_code, b.availability_label, b.stock_status_label,
      b.boardgamegeek_rating, b.source_url, b.hero_image_url, b.gallery_image_urls,
      b.short_description, b.supplementary_parameters, b.category_tags, b.genre_tags,
      b.game_type_tags, b.mechanic_tags, b.availability_status, b.is_available, b.is_preorder,
      b.min_age, b.min_players, b.max_players, b.min_playtime_minutes, b.max_playtime_minutes,
      b.ean_codes, b.manufacturer, b.metadata - 'priceMovement' - 'discovery')
$$;
reset search_path;
