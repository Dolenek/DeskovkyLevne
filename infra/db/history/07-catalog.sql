create or replace function offer_history.install_catalog() returns void
language plpgsql as $$
declare
  body text := replace(pg_get_functiondef('public.refresh_catalog_state_incremental(timestamptz)'::regprocedure),chr(13),'');
  prefix text := '  insert into tmp_changed_slugs (product_name_normalized)';
  suffix text := '  create temp table tmp_seller_state_delta';
  source_start text := '    from public.product_price_snapshots p';
  source_end text := E'  ),\n  ranked as (';
begin
  if position('offer_history.catalog_source' in body)>0 then return; end if;
  if strpos(body,prefix)=0 or strpos(body,suffix)<=strpos(body,prefix)
     or strpos(body,source_start)=0 or strpos(body,source_end)<=strpos(body,source_start)
     or strpos(body,'tmp_changed_source_slugs')=0 then
    raise exception 'Unexpected catalog function. Apply catalog source migration first.';
  end if;
  body := left(body,strpos(body,prefix)-1)||$scope$
  perform pg_advisory_xact_lock(hashtext('offer_history.refresh'));
  insert into tmp_changed_slugs
    select r.slug from offer_history.route r join offer_history.latest_source h using(offer_id)
     where p_since is null or h.checked_at>=p_since
    union select slug from offer_history.dirty
    union select product_name_normalized from public.catalog_slug_state where p_since is null
    union select product_name_normalized from public.catalog_slug_seller_state where p_since is null;
  get diagnostics v_changed_slug_count=row_count;
  create temp table tmp_changed_source_slugs on commit drop as select * from tmp_changed_slugs;
  analyze tmp_changed_slugs;
$scope$||substr(body,strpos(body,suffix));
  perform offer_history.install_projection(body,source_start,source_end);
end $$;

create or replace function offer_history.install_projection(body text,source_start text,source_end text)
returns void language plpgsql as $$
declare
  select_start text := E'  select\n    l.product_name_normalized,\n    l.seller,';
  join_end text := 'left join price_points ppt using (product_name_normalized, seller);';
begin
  if strpos(body,select_start)<=strpos(body,source_end) or strpos(body,join_end)<=strpos(body,select_start) then
    raise exception 'Unexpected seller stage';
  end if;
  body := left(body,strpos(body,source_start)-1)||$source$
    from offer_history.catalog_source p
    join offer_history.variants v using(slug)
    join tmp_changed_slugs changed on changed.product_name_normalized=p.slug
  ), latest as (
    select b.*,o.offer_id,case when f.id=b.id then 1 else 2 end as snapshot_count,
      f.price as initial_price
    from base b join offer_history.observation o on o.id=b.id
    cross join lateral (
      select id,price from offer_history.observation f
      where f.offer_id=o.offer_id and f.currency=b.currency_code
      order by checked_at,id limit 1
    ) f
  )
$source$||substr(body,strpos(body,select_start));
  body := offer_history.decorate_projection(body);
  body := left(body,strpos(body,'  from latest l')-1) || offer_history.price_joins()
    || substr(body,strpos(body,join_end)+length(join_end));
  if strpos(body,'p.slug as product_name_normalized')=0 or strpos(body,'offerChangedAt')=0
     or strpos(body,'delete from offer_history.dirty')=0 or strpos(body,'public.product_price_snapshots')>0 then
    raise exception 'Catalog projection is incompatible';
  end if;
  execute replace(replace(body,'public.refresh_catalog_state_incremental(',
    'offer_stage.refresh_catalog_state_incremental('),'public.catalog_slug_','offer_stage.catalog_slug_');
end $$;

create or replace function offer_history.price_joins() returns text language sql as $$
  select $joins$
  from latest l
  left join lateral (
    select price as previous_price from offer_history.observation h
    where h.offer_id=l.offer_id and h.currency=l.currency_code and h.price<>l.price_with_vat
    order by h.checked_at desc,h.id desc limit 1
  ) pd on true
  left join lateral (
    select jsonb_agg(jsonb_build_object('rawDate',price_date,'price',closing_price)
      order by price_date) as price_points
    from offer_history.day d where d.canonical_product_id=l.product_name_normalized and d.seller=l.seller
  ) ppt on true;
$joins$
$$;

create or replace function offer_history.decorate_projection(body text)
returns text language plpgsql as $$
begin
  body := replace(body,'fp.first_price,','l.initial_price as first_price,');
  body := replace(body,$old$public.canonical_product_slug(
        p.seller,
        p.product_code,
        p.product_name_normalized
      ) as product_name_normalized$old$,'p.slug as product_name_normalized');
  body := replace(body,'      p.metadata,',
    $meta$      p.metadata || jsonb_build_object('offerChangedAt',p.changed_at,
      'gameLanguage',v.language_key,'languageVariants',v.choices) as metadata,$meta$);
  body := replace(body,'p.product_name_original as product_name,',
    $name$p.product_name_original || case when jsonb_array_length(v.choices)>1
      and offer_history.language_of('[]',p.product_name_original)='und'
      and v.language_key not in ('und','zxx')
      then ' ('||upper(replace(v.language_key,'cs','cz'))||')' else '' end as product_name,$name$);
  body := replace(body,'  get diagnostics v_deleted_stale_slug_rows = row_count;',
    '  get diagnostics v_deleted_stale_slug_rows = row_count;
       delete from offer_history.dirty where slug in (select product_name_normalized from tmp_changed_slugs);');
  return body;
end $$;

-- Latest checked time is independent of the last material product change.
create or replace function offer_history.check_time() returns trigger
language plpgsql as $$
begin
  -- A seller-day may belong to another code. Only an unambiguous series
  -- can supply a historical check time missing from the full copies.
  if exists (
    select from offer_history.route r join offer_history.source_offer s using(offer_id)
    where r.slug=new.product_name_normalized and s.seller=new.seller
      and s.product_code<>new.product_code
  ) then return new; end if;
  select greatest(new.latest_scraped_at,max(last_scraped_at)) into new.latest_scraped_at
    from offer_history.day where canonical_product_id=new.product_name_normalized
      and seller=new.seller;
  return new;
end $$;
