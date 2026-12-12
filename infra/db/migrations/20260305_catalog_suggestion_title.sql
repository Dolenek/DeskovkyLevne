-- Rank only the presentation name. product_name_search also contains aliases
-- and seller codes and must remain the token matching source.
alter table public.catalog_slug_state
  add column if not exists suggestion_title text generated always as (
    trim(regexp_replace(
      lower(regexp_replace(normalize(product_name, NFD), U&'[\0300-\036F]', '', 'g')),
      '[^a-z0-9]+', ' ', 'g'
    ))
  ) stored;
