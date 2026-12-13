set search_path=offer_history,public;
create table if not exists original_family (
  offer_id bigint primary key references source_offer, original_slug text not null
);

-- A shop can reuse a code for multiple slugs. Keep each slug addressable
-- while compaction continues to compare the original seller/code stream.
create or replace view latest_source as
select distinct on (s.seller,s.product_code,s.raw_slug)
  s.seller,s.product_code,s.offer_id,latest.id as latest_id,latest.checked_at
from source_offer s
cross join lateral (
  select id,checked_at from observation where offer_id=s.offer_id
  order by checked_at desc,id desc limit 1
) latest
order by s.seller,s.product_code,s.raw_slug,latest.checked_at desc,latest.id desc;

create or replace view candidates as
with resolved as (
  select s.*, l.offer_id is not null as current_source, public.canonical_product_slug(s.seller,s.product_code,s.raw_slug) as family,
    exists(select 1 from public.canonical_product_aliases a
      where (lower(a.seller)=lower(s.seller) and lower(a.product_code)=lower(s.product_code))
         or (a.seller is null and a.product_name_normalized=s.raw_slug)) as manual
  from source_offer s left join latest_source l using(offer_id)
), families as (
  select family,bool_or(manual) as pinned,
    count(distinct language_key) as languages,
    coalesce(min(language_key) filter(where current_source and language_key='cs'),
      min(language_key) filter(where current_source and language_key<>'und'),'und') as preferred
  from resolved group by family
)
select offer_id,family,
  case when not c.variants or pinned or languages=1 or language_key=preferred then family
       else family||'-'||language_key end as slug,
  case when not c.variants or (pinned and languages>1) then 'und' else language_key end as language_key
from resolved join families using(family) cross join control c;

create table if not exists dirty (
  slug text primary key, marked_at timestamptz not null default clock_timestamp()
);
create or replace function resolve_routes() returns void
language plpgsql set search_path=offer_history,public as $$
begin
  perform pg_advisory_xact_lock(hashtext('offer_history.refresh'));
  create temporary table resolved_routes on commit drop as select * from candidates;
  if exists(select from resolved_routes group by slug having count(distinct family)>1) then
    raise exception 'Variant slug already used by another family';
  end if;
  insert into dirty(slug)
  select r.slug from route r join resolved_routes n using(offer_id) where r.slug<>n.slug
  union select n.slug from resolved_routes n left join route r using(offer_id)
    where (n.slug,n.family,n.language_key) is distinct from (r.slug,r.family,r.language_key)
  on conflict(slug) do update set marked_at=clock_timestamp();
  -- Existing siblings also need their navigation links refreshed.
  insert into dirty(slug)
  select distinct n.slug from resolved_routes n where n.family in (
    select family from resolved_routes join dirty using(slug)
    union select family from route join dirty using(slug)
  ) on conflict do nothing;
  insert into route(offer_id,family,slug,language_key)
  select offer_id,family,slug,language_key from resolved_routes
  on conflict(offer_id) do update set family=excluded.family,slug=excluded.slug,
    language_key=excluded.language_key,changed_at=clock_timestamp()
  where (route.slug,route.language_key,route.family) is distinct from
    (excluded.slug,excluded.language_key,excluded.family);
end $$;

create or replace view variants as
with distinct_slugs as (
  select distinct family,slug,language_key from route join latest_source using(offer_id)
)
select s.slug,s.language_key,
  jsonb_agg(jsonb_build_object('slug',v.slug,'language',v.language_key)
    order by v.slug) as choices
from distinct_slugs s join distinct_slugs v using(family)
group by s.slug,s.language_key;

create or replace view winner as
with current_codes as (
  -- Aliases can map multiple historical names of the same offer to one slug.
  select distinct on (r.slug,h.seller,h.product_code)
    r.slug,h.seller,h.product_code,h.offer_id,h.latest_id,h.checked_at
  from latest_source h join route r using(offer_id)
  order by r.slug,h.seller,h.product_code,h.checked_at desc,h.latest_id desc
), ranked as (
  select distinct on (h.slug,h.seller) h.*,o.currency
  from current_codes h
  join observation o on o.id=h.latest_id
  order by h.slug,h.seller,o.available desc,(o.currency='CZK') desc,o.currency collate "C",
    o.price,h.product_code collate "C",h.checked_at desc,h.latest_id desc
)
select r.slug,r.seller,r.product_code,r.offer_id,b.started_at,b.start_id,
  r.latest_id,r.checked_at,r.currency
from ranked r cross join lateral (
  select started_at,start_id from boundary b
  where b.seller=r.seller and b.product_code=r.product_code and not is_last
    and (b.started_at,b.start_id)<=(r.checked_at,r.latest_id)
  order by b.started_at desc,b.start_id desc limit 1
) b;

create or replace function mark_old_route() returns trigger
language plpgsql set search_path=offer_history,public as $$
begin
  -- Both aliases can already resolve to the same slug on a return visit.
  insert into dirty(slug) select distinct slug from route where offer_id in (old.offer_id,new.offer_id)
    on conflict(slug) do update set marked_at=clock_timestamp();
  return new;
end $$;
create or replace trigger source_moved after update on head
  for each row when (old.offer_id<>new.offer_id) execute function mark_old_route();

-- Fetch a single large payload for each winner. Read prices from narrow receipts.
create or replace view catalog_source as
select w.slug,w.checked_at,w.started_at as changed_at,(b.snapshot).*
from winner w cross join lateral (
  select snapshot from boundary b
  where (b.seller,b.product_code,b.started_at,b.start_id,b.is_last)=
    (w.seller,w.product_code,w.started_at,w.start_id,w.latest_id<>w.start_id)
    and (b.snapshot).id=w.latest_id
  limit 1
) b;

reset search_path;
