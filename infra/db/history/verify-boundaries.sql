-- Validate the private endpoint copies before starting compact ingestion.
-- Limit the window and full comparison to one source code at a time.
\set ON_ERROR_STOP on
begin isolation level repeatable read read only;
set local application_name='TlamaHistoryEndpoints';
set local statement_timeout='100min';
set local lock_timeout='3s';
set local work_mem='16MB';
set local max_parallel_workers_per_gather=0;
set local jit=off;
set local plan_cache_mode=force_generic_plan;
do $$
declare job record; checked int:=0; mismatch_count int; retained int; total bigint:=0;
begin
  if exists(select from offer_history.control where active)
     or exists(select from offer_history.batches where completed_at is null)
  then raise exception 'Expected a completed private backfill'; end if;
  for job in select seller,product_code from offer_history.batches order by 1,2 loop
    with ordered as (
      select p.id,p.scraped_at,row(p.*)::offer_history.payload as original,
        offer_history.same_product(row(p.*)::offer_history.payload,
          lag(row(p.*)::offer_history.payload) over w) is not true as is_end
      from public.product_price_snapshots p
      where p.seller=job.seller and p.product_code=job.product_code
      window w as (order by p.scraped_at desc,p.id desc)
    ), classified as (
      select id,original,is_end,lead(is_end,1,true) over
        (order by scraped_at desc,id desc) as is_start from ordered
    ), expected as (
      select id,not is_start as is_last,original from classified where is_start or is_end
    ), actual as (
      select (snapshot).id,is_last,snapshot from offer_history.boundary
      where seller=job.seller and product_code=job.product_code
    )
    select count(e.id),count(*) filter(where
      (e.is_last,e.original) is distinct from (a.is_last,a.snapshot))
      into retained,mismatch_count from expected e full join actual a using(id);
    if mismatch_count<>0 or retained=0 then
      raise exception 'Endpoint mismatch for % %',job.seller,job.product_code;
    end if;
    total:=total+retained;
    checked:=checked+1;
    if checked%1000=0 then raise notice 'Verified % offers, % copies',checked,total; end if;
  end loop;
  if total=0 or total<>(select count(*) from offer_history.boundary) then
    raise exception 'Unexpected total';
  end if;
  raise notice 'Verified all % offers, % copies',checked,total;
end $$;
commit;
