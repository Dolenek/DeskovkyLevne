set search_path=offer_history,public;
create table if not exists batches (
  seller text not null, product_code text not null, through_id bigint not null,
  copied bigint, completed_at timestamptz, primary key(seller,product_code)
);

-- Run once per scan, then call copy_batch in independent transactions until empty.
create or replace function stage_batches() returns bigint
language plpgsql set search_path=offer_history,public as $$
declare affected bigint;
begin
  if exists(select from control where active) then raise exception 'Cannot backfill active store'; end if;
  insert into batches(seller, product_code, through_id)
  select seller,product_code,max(id) from public.product_price_snapshots group by seller,product_code
  on conflict(seller,product_code) do update set through_id=excluded.through_id,completed_at=null
  where batches.through_id<excluded.through_id;
  get diagnostics affected=row_count;
  return affected;
end $$;

-- Never update a large tail for every historical observation. Hold the
-- candidate in memory until the next change confirms the last full copy.
create or replace function copy_stream(job batches) returns bigint
language plpgsql set search_path=offer_history,public as $$
declare s payload; previous payload; state head; written bigint:=0;
begin
  for s in select p.* from public.product_price_snapshots p
      where p.seller=job.seller and p.product_code=job.product_code and p.id<=job.through_id
      order by p.scraped_at,p.id loop
    if previous.id is null or not same_product(previous,s) then
      if previous.id<>state.start_id then perform save_boundary(previous,state,false); end if;
      state := row(s.seller,s.product_code,identify(s),s.scraped_at,s.id,s.id,s.scraped_at);
      perform save_boundary(s,state,true);
    end if;
    insert into observation values(s.id,null,state.offer_id,s.scraped_at,s.price_with_vat,
      s.list_price_with_vat,s.currency_code,coalesce(nullif(s.availability_status,'unknown'),
        public.catalog_availability_status(s.availability_label),'unknown'),
      s.is_available,s.is_preorder);
    written:=written+1;
    previous:=s;
  end loop;
  if previous.id<>state.start_id then perform save_boundary(previous,state,false); end if;
  state.latest_id:=previous.id;
  state.checked_at:=previous.scraped_at;
  insert into head select state.*;
  return written;
end $$;

create or replace function copy_batch(batch_size int default 8)
returns int language plpgsql set search_path=offer_history,public as $$
declare job batches; s payload; processed int:=0; written bigint;
begin
  if exists(select from control where active) then raise exception 'Cannot backfill active store'; end if;
  for job in select * from batches where completed_at is null order by seller,product_code
      limit batch_size for update skip locked loop
    if job.copied is null then
      written:=copy_stream(job);
    else
      written:=0;
      for s in select p.* from public.product_price_snapshots p
          where p.seller=job.seller and p.product_code=job.product_code and p.id<=job.through_id
          and not exists(select from observation o where o.id=p.id)
          order by p.scraped_at,p.id loop
        if append_copy(s)<>'retry' then written:=written+1; end if;
      end loop;
    end if;
    update batches set completed_at=clock_timestamp(),copied=coalesce(copied,0)+written
      where seller=job.seller and product_code=job.product_code;
    processed:=processed+1;
  end loop;
  return processed;
end $$;
reset search_path;
