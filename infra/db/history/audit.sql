\set ON_ERROR_STOP on
begin isolation level repeatable read read only;
set local statement_timeout='90min';
set local lock_timeout='2s';
set local max_parallel_workers_per_gather=0;
set local work_mem='64MB';
set local jit=off;
set local enable_seqscan=off;
set local enable_bitmapscan=off;
set local enable_sort=off;
select now(), sum(pg_total_relation_size(relid)) as source_bytes
from pg_partition_tree('public.product_price_snapshots') where isleaf;
with facts as (
  select seller, product_code, scraped_at, id,
    row(s.product_guid, s.product_name_original, s.product_name_normalized, s.price_with_vat,
      s.list_price_with_vat, s.currency_code, s.availability_label, s.stock_status_label,
      s.boardgamegeek_rating, s.source_url, s.hero_image_url, s.gallery_image_urls,
      s.short_description, s.supplementary_parameters, s.category_tags, s.genre_tags,
      s.game_type_tags, s.mechanic_tags, s.availability_status, s.is_available, s.is_preorder,
      s.min_age, s.min_players, s.max_players, s.min_playtime_minutes, s.max_playtime_minutes,
      s.ean_codes, s.manufacturer, s.metadata - 'priceMovement' - 'discovery') as content
  from public.product_price_snapshots s
), changes as (
  select seller, product_code, scraped_at, id,
    content is distinct from lag(content) over sequence as boundary
  from facts
  window sequence as (partition by seller,product_code order by scraped_at desc,id desc)
), marked as (
  select seller, boundary or lead(boundary,1,true) over sequence as keep
  from changes
  window sequence as (partition by seller,product_code order by scraped_at desc,id desc)
)
select seller,count(*) as original_rows,count(*) filter(where keep) as retained_rows,
  count(*) filter(where not keep) as redundant_rows
from marked group by rollup(seller);
commit;
