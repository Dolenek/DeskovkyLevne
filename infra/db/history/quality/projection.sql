-- Keep legitimate history even when the most recent receipt is a placeholder.
create or replace function offer_history.hide_rejected() returns trigger
language plpgsql as $$
begin
  if new.metadata->>'priceReview' is null then return new; end if;
  new.latest_price:=null;
  new.previous_price:=null;
  new.list_price_with_vat:=null;
  new.source_url:=null;
  new.availability_label:='Nedostupné';
  new.stock_status_label:=null;
  new.availability_status:='unavailable';
  new.is_available:=false;
  new.is_preorder:=false;
  new.is_discounted:=false;
  new.price_movement:='unchanged';
  return new;
end $$;
revoke all on function offer_history.hide_rejected() from public,anon,authenticated;
grant execute on function offer_history.hide_rejected() to tlamasite_maintenance;
create or replace trigger price_review before insert or update on public.catalog_slug_seller_state
  for each row execute function offer_history.hide_rejected();

-- Patch the installed compact functions in place, retaining owner and grants.
-- Fail closed if a newer projection no longer has the expected insertion points.
do $$
declare
  daily text:=pg_get_functiondef('offer_history.project_days()'::regprocedure);
  prior text:=pg_get_functiondef('offer_history.merge_prior_days()'::regprocedure);
begin
  if strpos(daily,'rejected_price')=0 then
    daily:=replace(daily,'from observation o join route r',
      'from (select * from observation obs where not exists(
         select from rejected_price x where x.receipt=obs.id)) o join route r');
    prior:=replace(prior,'from attributable a join refresh_scope','from accepted_prior a join refresh_scope');
    if strpos(daily,'rejected_price')=0 or strpos(prior,'accepted_prior')=0 then
      raise exception 'Unexpected daily projection';
    end if;
    execute daily;
    execute prior;
  end if;
end $$;

do $$
declare body text:=pg_get_functiondef('public.refresh_catalog_state_incremental(timestamptz)'::regprocedure);
begin
  if strpos(body,'refresh_price_drops()')>0 then return; end if;
  body:=replace(body,'p.list_price_with_vat,'||chr(10)||'      p.currency_code,',
    'offer_history.clean_list(p.seller,p.scraped_at,p.list_price_with_vat) as list_price_with_vat,
      p.currency_code,');
  body:=replace(body,'p.metadata || jsonb_build_object(''offerChangedAt''',
    'coalesce(p.metadata,''{}''::jsonb) || jsonb_build_object(''priceReview'',review.reason,''offerChangedAt''');
  body:=replace(body,'from offer_history.catalog_source p',
    'from offer_history.catalog_source p left join offer_history.rejected_price review on review.receipt=p.id');
  body:=replace(body,'changed.product_name_normalized=p.slug',
    'changed.product_name_normalized=p.slug where review.reason is distinct from ''category''');
  body:=replace(body,'cross join lateral (
      select id,price from offer_history.observation f',
    'left join lateral (
      select id,price from offer_history.observation f');
  body:=replace(body,'f.currency=b.currency_code',
    'f.currency=b.currency_code and not exists(select from offer_history.rejected_price x where x.receipt=f.id)');
  body:=replace(body,'limit 1'||chr(10)||'    ) f'||chr(10),'limit 1'||chr(10)||'    ) f on true'||chr(10));
  body:=replace(body,'h.price<>l.price_with_vat',
    'h.price<>l.price_with_vat and not exists(select from offer_history.rejected_price x where x.receipt=h.id)');
  body:=replace(body,'return jsonb_build_object(',
    'perform offer_history.refresh_price_drops();
     return jsonb_build_object(''price_alerts'',offer_history.price_alerts(p_since),');
  if not (body like all(array['%clean_list(%','%priceReview%','%review.receipt=p.id%',
      '%review.reason is distinct%','%x.receipt=f.id%','%x.receipt=h.id%','%) f on true%',
      '%refresh_price_drops()%'])) then raise exception 'Unexpected compact catalog'; end if;
  execute body;
end $$;
