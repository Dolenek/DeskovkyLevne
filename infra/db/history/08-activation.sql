create schema if not exists offer_stage;
revoke all on schema offer_stage from public,anon,authenticated;
grant usage on schema offer_stage to tlamasite_maintenance;
create table if not exists offer_stage.catalog_slug_state
  (like public.catalog_slug_state including all);
create table if not exists offer_stage.catalog_slug_seller_state
  (like public.catalog_slug_seller_state including all);

-- Apply the site's existing presentation and offer rules to private rows.
do $$
declare routine text; definition text;
begin
  foreach routine in array array['catalog_preferred_product_name(text)','catalog_preferred_description(text)',
    'catalog_preferred_hero_image(text)','catalog_preferred_gallery(text)','catalog_preferred_parameters(text)',
    'catalog_apply_current_offer()','apply_catalog_presentation_fallback()']
  loop
    definition:=pg_get_functiondef(('public.'||routine)::regprocedure);
    definition:=replace(definition,'FUNCTION public.','FUNCTION offer_stage.');
    definition:=replace(definition,'public.catalog_preferred_','offer_stage.catalog_preferred_');
    execute replace(definition,'public.catalog_slug_seller_state','offer_stage.catalog_slug_seller_state');
  end loop;
  perform offer_history.install_catalog();
end $$;
create or replace trigger catalog_current_offer before insert or update on offer_stage.catalog_slug_state
  for each row execute function offer_stage.catalog_apply_current_offer();
create or replace trigger catalog_presentation_fallback before insert or update on offer_stage.catalog_slug_state
  for each row execute function offer_stage.apply_catalog_presentation_fallback();
create or replace trigger source_check before insert or update on offer_stage.catalog_slug_seller_state
  for each row execute function offer_history.check_time();
revoke all on all functions in schema offer_stage from public,anon,authenticated;
grant execute on all functions in schema offer_stage to tlamasite_maintenance;
grant select,insert,update,delete on all tables in schema offer_stage to tlamasite_maintenance;

create or replace function offer_history.publish_catalog() returns void language plpgsql as $$
declare products text:=pg_get_viewdef(to_regclass('public.catalog_products'));
  routine text:=pg_get_functiondef('offer_stage.refresh_catalog_state_incremental(timestamptz)'::regprocedure);
begin
  create schema offer_previous;
  revoke all on schema offer_previous from public,anon,authenticated;
  alter table public.catalog_slug_seller_state set schema offer_previous;
  alter table public.catalog_slug_state set schema offer_previous;
  alter table offer_stage.catalog_slug_seller_state set schema public;
  alter table offer_stage.catalog_slug_state set schema public;
  create or replace trigger catalog_current_offer before insert or update on public.catalog_slug_state
    for each row execute function public.catalog_apply_current_offer();
  create or replace trigger catalog_presentation_fallback before insert or update on public.catalog_slug_state
    for each row execute function public.apply_catalog_presentation_fallback();
  perform offer_history.catalog_permissions();
  if products is not null then execute 'create or replace view public.catalog_products as '||products; end if;
  execute replace(routine,'offer_stage.','public.');
end $$;

create or replace function offer_history.catalog_permissions() returns void language plpgsql as $$
declare relation regclass;
begin
  foreach relation in array array['public.catalog_slug_state'::regclass,'public.catalog_slug_seller_state'::regclass]
  loop
    execute format('alter table %s enable row level security',relation);
    execute format('revoke all on %s from public,anon,authenticated,tlamasite_api',relation);
    execute format('grant select on %s to anon,tlamasite_api',relation);
    execute format('grant select,insert,update,delete on %s to tlamasite_maintenance,service_role',relation);
    execute format('create policy catalog_reader on %s for select to anon,tlamasite_api using(true)',relation);
    execute format('create policy catalog_writer on %s for all to tlamasite_maintenance using(true) with check(true)',relation);
  end loop;
end $$;

create sequence if not exists offer_history.receipt_id;
create or replace function offer_history.activate() returns void language plpgsql set search_path=public,pg_catalog as $$
begin
  if exists(select from offer_history.control where active) then return; end if;
  lock table public.product_price_snapshots in share mode nowait;
  if exists(select from offer_history.batches where completed_at is null)
     or exists(select from public.product_price_snapshots p left join offer_history.batches b using(seller,product_code)
       where b.through_id is null or p.id>b.through_id)
     or (select sum(copied) from offer_history.batches) is distinct from
        (select count(*)::numeric from public.product_price_snapshots)
  then raise exception 'Incomplete snapshot coverage'; end if;
  perform setval('offer_history.receipt_id',greatest(
    (select max(id) from offer_history.observation),
    (select last_value from public.product_price_snapshots_id_seq),1));
  perform offer_history.publish_catalog();
  perform offer_history.install_daily();
  alter table public.catalog_daily_price_history set schema offer_previous;
  create view public.catalog_daily_price_history as select * from offer_history.day;
  revoke all on public.catalog_daily_price_history from public,anon,authenticated;
  grant select on public.catalog_daily_price_history to tlamasite_api,tlamasite_maintenance;
  update offer_history.control set active=true;
end $$;

create or replace function offer_history.install_daily() returns void language plpgsql as $$
begin
  execute $daily$
    create or replace function public.refresh_catalog_daily_price_history(
      p_since timestamptz default null,p_until timestamptz default null)
    returns jsonb language sql as 'select offer_history.refresh_days(p_since,p_until)'
  $daily$;
  execute $rebuild$
    create or replace function public.rebuild_catalog_daily_price_history_for_canonical_product(
      p_canonical_product_id text) returns jsonb language plpgsql as $function$
    begin
      if nullif(trim(p_canonical_product_id),'') is null then raise exception 'Empty slug'; end if;
      insert into offer_history.dirty(slug) values(p_canonical_product_id) on conflict do nothing;
      return offer_history.refresh_days(current_date, current_date);
    end $function$
  $rebuild$;
end $$;

revoke all on all functions in schema offer_history from public,anon,authenticated;
revoke all on all tables in schema offer_history from public,anon,authenticated;
grant select on all tables in schema offer_history to tlamasite_maintenance;
grant insert on offer_history.original_family to tlamasite_maintenance;
grant insert,update,delete on offer_history.day,offer_history.route,offer_history.dirty to tlamasite_maintenance;
grant execute on function offer_history.refresh_days(timestamptz,timestamptz),
  offer_history.project_days(),offer_history.merge_prior_days(),offer_history.resolve_routes(),offer_history.check_time(),
  offer_history.language_of(jsonb,text),offer_history.language_tokens(text) to tlamasite_maintenance;
grant usage on schema offer_history to tlamasite_api;
grant select on offer_history.variants to tlamasite_api;
