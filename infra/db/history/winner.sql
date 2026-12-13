create or replace view offer_history.winner as
with current_codes as (
  -- Aliases can map multiple historical names of the same offer to one slug.
  select distinct on (r.slug,h.seller,h.product_code)
    r.slug,h.seller,h.product_code,h.offer_id,h.latest_id,h.checked_at
  from offer_history.latest_source h join offer_history.route r using(offer_id)
  order by r.slug,h.seller,h.product_code,h.checked_at desc,h.latest_id desc
), verified as (
  -- Relative to real checks, so midnight, outages and delayed rebuilds do not
  -- change the outcome. A check never verifies another code's price.
  select c.*,max(checked_at) over (partition by slug,seller) as newest_check
  from current_codes c
), ranked as (
  select distinct on (h.slug,h.seller) h.*,o.currency
  from verified h join offer_history.observation o on o.id=h.latest_id
  where h.checked_at >= h.newest_check - interval '24 hours'
  order by h.slug,h.seller,o.available desc,(o.currency='CZK') desc,o.currency collate "C",
    o.price,h.product_code collate "C",h.checked_at desc,h.latest_id desc
)
select r.slug,r.seller,r.product_code,r.offer_id,b.started_at,b.start_id,
  r.latest_id,r.checked_at,r.currency
from ranked r cross join lateral (
  select started_at,start_id from offer_history.boundary b
  where b.seller=r.seller and b.product_code=r.product_code and not is_last
    and (b.started_at,b.start_id)<=(r.checked_at,r.latest_id)
  order by b.started_at desc,b.start_id desc limit 1
) b;
