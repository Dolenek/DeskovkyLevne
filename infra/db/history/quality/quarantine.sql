-- Historical import boundaries (Prague time). Never infer a new price from
-- a malformed value. Keep original receipts, runs and legacy days intact.
create table if not exists offer_history.rejected_price (
  receipt bigint primary key references offer_history.observation(id),
  reason text not null, reviewed_at timestamptz not null default now()
);
revoke all on offer_history.rejected_price from public,anon,authenticated;
grant select on offer_history.rejected_price to tlamasite_maintenance;

insert into offer_history.rejected_price(receipt,reason)
select o.id,case s.seller
  when 'hras' then 'category'
  when 'planetaher' then 'unavailable-placeholder'
  when 'albi' then 'unit-instead-of-pack'
  when 'ludopolis' then 'pre-view-item-related-price' end
from offer_history.source_offer s join offer_history.observation o using(offer_id)
where (s.seller='hras' and s.raw_slug in ('oink-games','strategicke-hry','detske-hry','rodinne-stolni-hry')
    and o.checked_at<'2026-12-16')
  or (s.seller='planetaher' and o.price=0 and not o.available and o.checked_at<'2026-06-12')
  or (s.seller='albi' and o.list_price=588 and
     ((s.product_code='51711' and o.price=9) or (s.product_code='59474' and o.price=44))
     and s.raw_slug like '%-set-12-ks' and o.checked_at<'2026-08-01')
  or (s.seller='ludopolis' and o.checked_at<'2026-06-21 17:17+02'
    and exists(select from offer_history.observation good where good.offer_id=o.offer_id
      and good.currency=o.currency and good.checked_at>='2026-06-21 17:17+02'
      and good.checked_at<'2026-07-15' and good.price<>o.price)
    and not exists(select from offer_history.observation same_price where same_price.offer_id=o.offer_id
      and same_price.currency=o.currency and same_price.checked_at>='2026-06-21 17:17+02'
      and same_price.checked_at<'2026-07-15' and same_price.price=o.price))
on conflict do nothing;
analyze offer_history.rejected_price;

-- Older aggregates may contain repeated checks missing from the compact
-- import. Exclude contaminated windows before merging them into clean checks.
create or replace view offer_history.accepted_prior as
select * from offer_history.attributable a where not (
  (a.seller='hras' and a.canonical_product_id in
    ('oink-games','strategicke-hry','detske-hry','rodinne-stolni-hry'))
  or (a.seller='planetaher' and a.min_price=0 and a.price_date<'2026-06-12')
  or (a.seller='albi' and a.canonical_product_id in
    ('vykopej-a-objevuj-farma-set-12-ks','vykopej-a-objevuj-draci-set-12-ks')
    and a.price_date<'2026-08-01' and a.min_price in (9,44))
  or (a.seller='ludopolis' and a.price_date<='2026-06-21' and exists(
    select from offer_history.rejected_price x join offer_history.observation o on o.id=x.receipt
    join offer_history.route r using(offer_id)
    where x.reason='pre-view-item-related-price' and r.slug=a.slug
  ))
);
grant select on offer_history.accepted_prior to tlamasite_maintenance;

-- Old list prices were picked from globally scoped selectors. The underlying
-- sale prices remain usable, including for comparisons and historical charts.
create table if not exists offer_history.list_cutoff (
  shop text primary key, reliable_from timestamptz not null
);
insert into offer_history.list_cutoff values
  ('knihydobrovsky',now()),('tlamagames','2026-06-19 15:46+02')
on conflict do nothing;
grant select on offer_history.list_cutoff to tlamasite_maintenance;

create or replace function offer_history.clean_list(shop_id text, checked timestamptz, amount numeric)
returns numeric language sql stable as $$
  select case when amount is not null and not exists(
    select from offer_history.list_cutoff where shop=shop_id and checked<reliable_from
  ) then amount end
$$;
revoke all on function offer_history.clean_list(text,timestamptz,numeric) from public,anon,authenticated;
grant execute on function offer_history.clean_list(text,timestamptz,numeric) to tlamasite_maintenance;
