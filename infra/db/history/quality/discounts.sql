-- One source of truth for catalog cards, order, filters and the seller feed.
create table if not exists offer_history.price_drop (
  slug text not null, shop text not null, checked_at timestamptz not null,
  amount numeric not null, currency text not null, reference numeric not null,
  changed_at timestamptz not null, expires_at timestamptz not null,
  primary key(slug,shop)
);

create or replace view public.catalog_price_drops as
select slug as drop_slug,shop as drop_shop,checked_at as drop_checked,amount as drop_amount,
  currency as drop_currency, reference as drop_reference, changed_at as drop_changed,
  1 - amount / reference as drop_ratio,
  jsonb_build_object('type','previous','reference',reference,
    'percent',least(99,round(100*(1-amount/reference))),
    'changedAt',changed_at,'expiresAt',expires_at) as discount
from offer_history.price_drop where expires_at >= now() and checked_at <= now();
revoke all on public.catalog_price_drops from public,anon,authenticated;
grant select on public.catalog_price_drops to tlamasite_api,tlamasite_maintenance;

-- The second most recent distinct Prague day determines when the two-day
-- evidence expires. A single check of an extreme drop is insufficient.
create or replace function offer_history.drop_evidence(
  source_id bigint, unit text, current_amount numeric, prior numeric, checked timestamptz
) returns table(changed timestamptz,expires timestamptz)
language sql stable set search_path=offer_history,pg_catalog set timezone='Europe/Prague' as $$
  with checks as materialized (
    select checked_at,id,price from observation o
    where offer_id=source_id and currency=unit and checked_at<=checked
      and checked_at>=now()-interval '30 days'
      and not exists(select from rejected_price x where x.receipt=o.id)
  ), previous as (
    select * from checks where price<>current_amount order by checked_at desc,id desc limit 1
  ), evidence as (
    select max(checked_at) as confirmed from checks where price=prior
    group by checked_at::date order by confirmed desc offset 1 limit 1
  )
  select min(c.checked_at),least(checked+interval '48 hours',e.confirmed+interval '30 days')
  from previous p cross join evidence e join checks c on true
  where (c.checked_at,c.id)>(p.checked_at,p.id) and p.price=prior
    and current_amount>0 and current_amount<=prior*0.95
    and checked between now()-interval '48 hours' and now()
  group by e.confirmed
  having count(*)>=case when current_amount<=prior*0.1 then 2 else 1 end
$$;

create or replace function offer_history.refresh_price_drops() returns void
language plpgsql set search_path=offer_history,pg_catalog as $$
begin
  delete from price_drop;
  insert into price_drop
  select w.slug,w.seller,w.checked_at,s.latest_price,w.currency,s.previous_price,e.changed,e.expires
  from winner w join public.catalog_slug_seller_state s
    on s.product_name_normalized=w.slug and s.seller=w.seller and s.product_code=w.product_code
      and s.latest_scraped_at=w.checked_at and s.currency_code=w.currency
  cross join lateral drop_evidence(w.offer_id,w.currency,s.latest_price,s.previous_price,w.checked_at) e
  where public.catalog_offer_status(s.availability_label)='available'
    and w.checked_at between now()-interval '48 hours' and now()
    and s.latest_price>0 and s.latest_price<=s.previous_price*0.95;
end $$;

create or replace function offer_history.price_alerts(since_at timestamptz) returns jsonb
language sql stable as $$
  select coalesce(jsonb_agg(jsonb_build_object('seller',seller,'count',n,'example',example)),'[]')
  from (
    select seller,count(*) n,min(product_name_normalized) example
    from public.catalog_slug_seller_state
    where latest_scraped_at>=coalesce(since_at,now()-interval '48 hours')
      and (latest_price<=previous_price*0.1 or latest_price>=previous_price*10 and previous_price>0
        or latest_price<=list_price_with_vat*0.1 and list_price_with_vat>0)
    group by seller
  ) grouped
$$;

revoke all on offer_history.price_drop from public,anon,authenticated;
grant select,insert,delete on offer_history.price_drop to tlamasite_maintenance;
revoke all on function offer_history.refresh_price_drops(),
  offer_history.drop_evidence(bigint,text,numeric,numeric,timestamptz),
  offer_history.price_alerts(timestamptz) from public,anon,authenticated;
grant execute on function offer_history.refresh_price_drops(),
  offer_history.drop_evidence(bigint,text,numeric,numeric,timestamptz),
  offer_history.price_alerts(timestamptz) to tlamasite_maintenance;
