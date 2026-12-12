-- Optional, after activation and coverage review. Run as the legacy owner
-- with permission to SET ROLE postgres. All original relations survive.
\set ON_ERROR_STOP on
begin;
set local lock_timeout='3s';
set local statement_timeout='15min';
set local search_path=pg_catalog,public;
set local jit=off;
do $$ begin
  if not exists(select from offer_history.control where active)
     or to_regclass('offer_previous.product_catalog_index') is not null then
    raise exception 'Expected an active compact catalog and unswitched legacy views';
  end if;
  if pg_get_serial_sequence('public.product_price_snapshots_legacy','id')::regclass
      is distinct from 'public.product_price_snapshots_id_seq'::regclass then
    raise exception 'Unexpected legacy identity owner';
  end if;
end $$;

set local role postgres;
create schema offer_compat;
revoke all on schema offer_compat from public,anon,authenticated;

-- Use the current projections with the exact legacy column order and types.
-- The code-only compatibility index keeps one row per code. It is never a
-- chart source. It cannot represent multiple sellers sharing a product code.
do $$
declare spec record; fields text; definition text; idx record;
begin
  for spec in select * from (values
    ('product_catalog_index','catalog_slug_seller_state',true),
    ('catalog_slug_seller_summary','catalog_slug_seller_state',false),
    ('catalog_slug_summary','catalog_slug_state',false)
  ) as specs(target,source,per_code) loop
    select string_agg(format('%I::%s as %I',attname,format_type(atttypid,atttypmod),attname),
                      ',' order by attnum) into fields
      from pg_attribute where attrelid=format('public.%I',spec.target)::regclass
      and attnum>0 and not attisdropped;
    definition := format('create materialized view offer_compat.%I as select %s %s from public.%I %s',
      spec.target,case when spec.per_code then 'distinct on (product_code)' else '' end,
      fields,spec.source,case when spec.per_code then
        'order by product_code,latest_scraped_at desc,seller,product_name_normalized' else '' end);
    execute definition;
    for idx in select indexdef from pg_indexes where schemaname='public' and tablename=spec.target loop
      execute replace(idx.indexdef,' ON public.',' ON offer_compat.');
    end loop;
  end loop;
end $$;

do $$
begin
  if exists(
    select 1 from pg_attribute a join pg_class c on c.oid=a.attrelid
    left join pg_attribute b on b.attrelid=format('public.%I',c.relname)::regclass and b.attnum=a.attnum
    where c.relnamespace='offer_compat'::regnamespace and c.relkind='m' and a.attnum>0
    and (a.attname,a.atttypid,a.atttypmod) is distinct from (b.attname,b.atttypid,b.atttypmod)
  ) or (select count(*) from offer_compat.catalog_slug_summary)<>(select count(*) from public.catalog_slug_state)
    or (select count(*) from offer_compat.catalog_slug_seller_summary)<>(select count(*) from public.catalog_slug_seller_state)
    or (select count(*) from offer_compat.product_catalog_index)<>
       (select count(distinct product_code) from public.catalog_slug_seller_state)
  then raise exception 'Legacy projection shape or coverage mismatch'; end if;
end $$;
revoke all on all tables in schema offer_compat from public,anon,authenticated,tlamasite_api;
grant select on all tables in schema offer_compat to service_role;
grant select on offer_compat.product_catalog_index to anon,authenticated;
grant select on offer_compat.catalog_slug_summary,offer_compat.catalog_slug_seller_summary to tlamasite_api;

reset role;
-- An IDENTITY sequence has an internal dependency. Keep that identity intact
-- and bind a new sequence to the conventional name and the partitioned parent.
lock table public.product_price_snapshots,public.product_price_snapshots_legacy in access exclusive mode nowait;
alter sequence public.product_price_snapshots_id_seq rename to product_price_snapshots_legacy_id_seq;
set local role postgres;
create sequence public.product_price_snapshots_id_seq owned by public.product_price_snapshots.id;
revoke all on public.product_price_snapshots_id_seq from public,anon,authenticated;
grant usage,select on public.product_price_snapshots_id_seq to service_role;
reset role;
select setval('public.product_price_snapshots_id_seq',greatest(
  (select last_value from public.product_price_snapshots_legacy_id_seq),
  (select last_value from offer_history.receipt_id)));
alter table public.product_price_snapshots alter column id
  set default nextval('public.product_price_snapshots_id_seq'::regclass);
do $$ begin
  if exists(select from pg_depend where refobjid='public.product_price_snapshots_legacy_id_seq'::regclass
     and refclassid='pg_class'::regclass and classid='pg_attrdef'::regclass)
    or pg_get_serial_sequence('public.product_price_snapshots','id')::regclass
       is distinct from 'public.product_price_snapshots_id_seq'::regclass
  then raise exception 'Legacy sequence dependency remains'; end if;
end $$;

alter materialized view public.catalog_slug_summary set schema offer_previous;
alter materialized view public.catalog_slug_seller_summary set schema offer_previous;
alter materialized view public.product_catalog_index set schema offer_previous;
alter materialized view offer_compat.catalog_slug_summary set schema public;
alter materialized view offer_compat.catalog_slug_seller_summary set schema public;
alter materialized view offer_compat.product_catalog_index set schema public;
commit;
