\set ON_ERROR_STOP on
begin isolation level repeatable read read only;
set local statement_timeout='60min';
set local lock_timeout='2s';
set local max_parallel_workers_per_gather=0;
-- Legacy ID is a GENERATED ALWAYS AS IDENTITY. Its sequence cannot simply be reassigned.
select pg_get_serial_sequence('public.product_price_snapshots_legacy','id') as identity_sequence;
select distinct v.relname as dependent_view,c.relname as source
from pg_depend d join pg_rewrite r on r.oid=d.objid and d.classid='pg_rewrite'::regclass
join pg_class v on v.oid=r.ev_class join pg_class c on c.oid=d.refobjid
where d.refclassid='pg_class'::regclass and v.oid<>c.oid and c.relname in (
  'product_price_snapshots_legacy','catalog_slug_seller_summary','product_catalog_index');
with coverage as (
  select l.id, s.id is null as missing,
    row(l.seller,l.product_code,l.product_guid,l.product_name_original,l.price_with_vat,
      l.list_price_with_vat,l.currency_code,l.availability_label,l.stock_status_label,
      l.boardgamegeek_rating,l.source_url,l.metadata,l.hero_image_url,l.gallery_image_urls,
      l.short_description,l.supplementary_parameters,l.product_name_normalized)
    is distinct from
    row(s.seller,s.product_code,s.product_guid,s.product_name_original,s.price_with_vat,
      s.list_price_with_vat,s.currency_code,s.availability_label,s.stock_status_label,
      s.boardgamegeek_rating,s.source_url,s.metadata,s.hero_image_url,s.gallery_image_urls,
      s.short_description,s.supplementary_parameters,s.product_name_normalized) as differs
  from public.product_price_snapshots_legacy l
  left join public.product_price_snapshots s
    on s.id=l.id and s.scraped_at=l.scraped_at and s.scraped_at<'2026-03-01'::timestamptz
)
select count(*) as legacy_rows,count(*) filter(where missing) as missing_rows,
  count(*) filter(where not missing and differs) as changed_rows from coverage;
commit;
