set search_path=offer_history,public;
create table if not exists head (
  seller text not null, product_code text not null,
  offer_id bigint not null references source_offer,
  started_at timestamptz not null, start_id bigint not null,
  latest_id bigint not null, checked_at timestamptz not null,
  primary key (seller,product_code)
);

create or replace function save_boundary(s payload, previous head, changed boolean)
returns void language sql set search_path=offer_history,public as $$
  insert into boundary(seller,product_code,started_at,start_id,is_last,snapshot)
  values(s.seller,s.product_code,case when changed then s.scraped_at else previous.started_at end,
    case when changed then s.id else previous.start_id end,not changed,s)
  on conflict (seller,product_code,started_at,start_id,is_last) do update
    set snapshot=excluded.snapshot where excluded.is_last
$$;

create or replace function save_check(s payload, previous head, changed boolean, token uuid)
returns void language plpgsql set search_path=offer_history,public as $$
declare source_id bigint := case when changed then identify(s) else previous.offer_id end;
begin
  insert into observation
  values(s.id,token,source_id,s.scraped_at,s.price_with_vat,s.list_price_with_vat,
    s.currency_code,coalesce(nullif(s.availability_status,'unknown'),
      public.catalog_availability_status(s.availability_label),'unknown'),
    s.is_available,s.is_preorder);
  insert into head values(s.seller,s.product_code,source_id,
    case when changed then s.scraped_at else previous.started_at end,
    case when changed then s.id else previous.start_id end,s.id,s.scraped_at)
  on conflict (seller,product_code) do update set
    offer_id=excluded.offer_id, started_at=excluded.started_at, start_id=excluded.start_id,
    latest_id=excluded.latest_id,checked_at=excluded.checked_at;
end $$;

create or replace function append_copy(s payload,token uuid default null)
returns text language plpgsql set search_path=offer_history,public as $$
declare previous head; prior payload; changed boolean;
begin
  if nullif(trim(s.seller),'') is null or nullif(trim(s.product_code),'') is null
    or nullif(trim(s.product_name_normalized),'') is null then raise exception 'Missing offer key'; end if;
  perform pg_advisory_xact_lock(hashtext(s.seller),hashtext(s.product_code));
  if token is not null and exists(select from observation where request_id=token) then return 'retry'; end if;
  if token is null and exists(select from observation where id=s.id) then return 'retry'; end if;
  select * into previous from head where seller=s.seller and product_code=s.product_code;
  if (s.scraped_at,s.id)<=(previous.checked_at,previous.latest_id) then
    raise exception 'Out-of-order offer check % % %',s.seller,s.product_code,s.id;
  end if;
  select (b.snapshot).* into prior from boundary b where b.seller=s.seller
    and b.product_code=s.product_code and b.started_at=previous.started_at
    and b.start_id=previous.start_id and not b.is_last;
  if previous.start_id is not null and not found then raise exception 'Missing period start'; end if;
  changed := previous.start_id is null or not same_product(prior,s);
  if token is not null then
    s.metadata := s.metadata || jsonb_build_object('priceMovement', movement(prior,s));
  end if;
  perform save_boundary(s,previous,changed);
  perform save_check(s,previous,changed,token);
  return case when changed then 'changed' else 'unchanged' end;
end $$;

create or replace function movement(prior payload,s payload) returns jsonb language sql immutable as $$
  select jsonb_strip_nulls(jsonb_build_object(
    'previousPriceWithVat',prior.price_with_vat,'currentPriceWithVat',s.price_with_vat,
    'previousListPriceWithVat',prior.list_price_with_vat,'currentListPriceWithVat',s.list_price_with_vat,
    'returnedToListPrice',coalesce(s.list_price_with_vat=s.price_with_vat,false),
    'direction',case when prior.price_with_vat<s.price_with_vat then 'increase'
      when prior.price_with_vat>s.price_with_vat then 'decrease' else 'unchanged' end))
$$;

create or replace function record_check(product jsonb,checked timestamptz,token uuid)
returns text language plpgsql set search_path=offer_history,public as $$
declare s payload;
begin
  if not exists(select from control where active) or token is null or checked is null then
    raise exception 'Offer history inactive or missing receipt'; end if;
  s := jsonb_populate_record(null::payload,product);
  s.id := nextval('offer_history.receipt_id');
  s.scraped_at := checked;
  if s.price_with_vat is null or s.currency_code is null or s.source_url is null
    or s.product_name_original is null or s.metadata is null then raise exception 'Incomplete check'; end if;
  return append_copy(s,token);
end $$;
reset search_path;
