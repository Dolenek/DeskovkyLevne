set search_path=offer_history,public;
create table if not exists day (like public.catalog_daily_price_history including all);
do $$ begin
  if to_regclass('offer_history.prior_day') is null then
    create view offer_history.prior_day as select * from public.catalog_daily_price_history;
  end if;
end $$;

-- An older aggregate can fill in skipped checks only for an unambiguous source.
create or replace view attributable as
with mapped as (
  select f.original_slug as family,
    s.seller,min(r.slug) slug
  from source_offer s join route r using(offer_id) join original_family f using(offer_id)
  group by 1,2 having count(distinct (s.product_code,s.language_key,r.slug))=1
), safe_mapping as (
  select *,count(*) over(partition by slug,seller) as target_sources from mapped
)
select m.slug, p.* from prior_day p join safe_mapping m
  on m.family=p.canonical_product_id and m.seller=p.seller and m.target_sources=1;

create or replace function refresh_days(since_at timestamptz,until_at timestamptz)
returns jsonb language plpgsql set search_path=offer_history,public set timezone='Europe/Prague' as $$
declare affected bigint;
begin
  perform resolve_routes();
  insert into original_family(offer_id,original_slug)
    select offer_id,family from route on conflict do nothing;
  create temporary table refresh_scope on commit drop as
    select slug, null::date since_day, null::date until_day from dirty
    union all select distinct slug,since_at::date,until_at::date from route
      where not exists(select from dirty where dirty.slug=route.slug);
  create unique index on refresh_scope(slug);
  analyze refresh_scope;
  delete from day d using refresh_scope x where d.canonical_product_id=x.slug
    and (x.since_day is null or d.price_date>=x.since_day)
    and (x.until_day is null or d.price_date<x.until_day);
  perform project_days();
  affected:=merge_prior_days();
  return jsonb_build_object('prior_days',affected);
end $$;

create or replace function merge_prior_days() returns bigint
language plpgsql set search_path=offer_history,public set timezone='Europe/Prague' as $$
declare affected bigint;
begin
  insert into day
  with live_checks as (
    select r.slug,s.seller,o.checked_at::date price_date,count(*)::int as n
    from observation o join route r using(offer_id) join source_offer s using(offer_id)
    where o.request_id is not null
      and o.checked_at < (select max(price_date)+1 from prior_day)
    group by 1,2,3
  )
  select a.slug,a.slug,a.seller,a.price_date,a.currency_code,a.opening_price,a.closing_price,
    a.min_price,a.max_price,a.list_price_with_vat,a.availability_status,a.is_available,
    a.is_preorder,a.snapshot_count+coalesce(l.n,0),a.first_scraped_at,a.last_scraped_at,a.updated_at
  from attributable a join refresh_scope x using(slug)
  left join live_checks l using(slug,seller,price_date)
  where (x.since_day is null or a.price_date>=x.since_day)
    and (x.until_day is null or a.price_date<x.until_day)
  on conflict(canonical_product_id,seller,price_date) do update
    set snapshot_count=greatest(day.snapshot_count,excluded.snapshot_count),
      first_scraped_at=least(day.first_scraped_at,excluded.first_scraped_at),
      last_scraped_at=greatest(day.last_scraped_at,excluded.last_scraped_at),
      min_price=least(day.min_price,excluded.min_price),max_price=greatest(day.max_price,excluded.max_price),
      closing_price=case when excluded.last_scraped_at>day.last_scraped_at then excluded.closing_price else day.closing_price end,
      opening_price=case when excluded.first_scraped_at<day.first_scraped_at then excluded.opening_price else day.opening_price end
  where day.currency_code=excluded.currency_code and (
    day.snapshot_count<excluded.snapshot_count or day.first_scraped_at>excluded.first_scraped_at
    or day.last_scraped_at<excluded.last_scraped_at or day.min_price>excluded.min_price
    or day.max_price<excluded.max_price);
  get diagnostics affected=row_count;
  return affected;
end $$;

create or replace function project_days() returns void
language plpgsql set search_path=offer_history,public set timezone='Europe/Prague' as $$
begin
  insert into day
  with readings as (
    select r.slug,s.seller,s.product_code,o.*,o.checked_at::date as price_date
    from observation o join route r using(offer_id) join source_offer s using(offer_id)
    join refresh_scope x using(slug)
    where (x.since_day is null or o.checked_at>=x.since_day)
      and (x.until_day is null or o.checked_at<x.until_day)
  ), prices as (
    select *,last_value(price) over w as opening,min(price) over w as low,max(price) over w as high,
      count(*) over w as n,min(checked_at) over w as first_check,
      row_number() over w as position
    from readings window w as (partition by slug,seller,product_code,price_date,currency order by checked_at desc,id desc
      rows between unbounded preceding and unbounded following)
  )
  select distinct on (slug,seller,price_date) slug,slug,seller,price_date,currency,
    opening,price,low,high,list_price,availability,available,preorder,n,first_check,checked_at,now()
  from prices where position=1
  order by slug,seller,price_date,available desc,(currency='CZK') desc,currency collate "C",
    price,product_code collate "C";
end $$;
reset search_path;
