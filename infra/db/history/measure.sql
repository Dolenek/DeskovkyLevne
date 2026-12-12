-- Run after the last delta while the old writer is quiescent.
begin read only;
with sizes as (
  select (select sum(pg_total_relation_size(relid))
          from pg_partition_tree('public.product_price_snapshots') where isleaf) original,
    (select sum(pg_total_relation_size(relid))
          from pg_partition_tree('offer_history.boundary') where isleaf) boundaries,
    (select sum(pg_total_relation_size(oid)) from pg_class
       where relnamespace='offer_history'::regnamespace and relkind in ('r','S')
         and relname !~ '^boundary_' and relname<>'day') supporting,
    pg_total_relation_size('offer_history.day') as new_days,
    pg_total_relation_size('public.catalog_slug_state')
      + pg_total_relation_size('public.catalog_slug_seller_state') as old_catalog,
    pg_total_relation_size('offer_stage.catalog_slug_state')
      + pg_total_relation_size('offer_stage.catalog_slug_seller_state') as new_catalog
)
-- The original daily table remains in both layouts.
select *,original-boundaries-supporting as history_difference_bytes,
  original+old_catalog-boundaries-supporting-new_days-new_catalog as layout_difference_bytes,
  round(100*(original-boundaries-supporting)/nullif(original,0),2) as saved_percent
from sizes;
with raw_counts as (select seller,count(*) as original_rows from public.product_price_snapshots group by 1),
  compact as (select seller,count(*) as kept from offer_history.boundary group by 1),
  checks as (select s.seller,count(*) as receipts from offer_history.observation o
    join offer_history.source_offer s using(offer_id) where request_id is null group by 1)
select *,original_rows-kept as redundant_rows from raw_counts
full join compact using(seller) full join checks using(seller) order by original_rows desc;
select seller,count(*) as colliding_families from (
  select seller,family from offer_history.route join offer_history.source_offer using(offer_id)
  group by 1,2 having count(distinct route.language_key)>1
) collisions group by 1;
select count(*) as unresolved_legacy_days from offer_history.prior_day p
where not exists(select from offer_history.attributable a where (a.canonical_product_id,a.seller,a.price_date)
   =(p.canonical_product_id,p.seller,p.price_date));
commit;
