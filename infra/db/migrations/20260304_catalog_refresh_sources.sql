-- Keep the existing refresh signature, privileges and aggregation stages. Only
-- replace the source selection in the 20260229 definition. Refuse an unknown
-- definition instead of silently installing a partial fix.
do $migration$
declare
  routine text := replace(pg_get_functiondef(
    'public.refresh_catalog_state_incremental(timestamptz)'::regprocedure
  ), chr(13), '');
  original text := $old$  insert into tmp_changed_source_slugs (product_name_normalized)
  select distinct lower(trim(s.product_name_normalized))
  from public.product_price_snapshots s
  where s.product_name_normalized is not null
    and trim(s.product_name_normalized) <> ''
    and (p_since is null or s.scraped_at >= p_since)
  union
  select lower(trim(alias.product_name_normalized))
  from public.canonical_product_aliases alias
  join tmp_changed_slugs changed
    on changed.product_name_normalized = alias.canonical_product_id
  where alias.product_name_normalized is not null
    and trim(alias.product_name_normalized) <> '';$old$;
  replacement text := $new$  -- Include the original slug even if only an alias changed.
  insert into tmp_changed_source_slugs (product_name_normalized)
  select product_name_normalized from tmp_changed_slugs
  union
  select lower(trim(alias.product_name_normalized))
  from public.canonical_product_aliases alias
  join tmp_changed_slugs changed on changed.product_name_normalized = alias.canonical_product_id
  where nullif(trim(alias.product_name_normalized), '') is not null
  union
  -- A shop can rename its URL without changing its code. Include every such
  -- snapshot, even outside the window. The base query rechecks its identity.
  select snapshot.product_name_normalized
  from public.canonical_product_aliases alias
  join tmp_changed_slugs changed on changed.product_name_normalized = alias.canonical_product_id
  join public.product_price_snapshots snapshot
    on lower(trim(snapshot.seller)) = lower(alias.seller)
   and lower(trim(snapshot.product_code)) = lower(alias.product_code)
  where nullif(trim(alias.seller), '') is not null
    and nullif(trim(alias.product_code), '') is not null
    and nullif(trim(snapshot.product_name_normalized), '') is not null;$new$;
  cleanup text := 'where canonical_slug.product_name_normalized is null';
begin
  if strpos(routine, replacement) > 0 then return; end if;
  if strpos(routine, original) = 0 or array_length(string_to_array(routine, cleanup), 1) <> 3 then
    raise exception 'Unexpected catalog refresh definition. Check the 20260229 migration.';
  end if;
  -- A code-only alias may share a raw slug with another, unchanged product.
  -- Only a full rebuild knows all live canonical IDs and can prune stale IDs.
  routine := replace(routine, cleanup, cleanup || ' and p_since is null');
  execute replace(routine, original, replacement);
end;
$migration$;
