set search_path=offer_history,public;
create or replace function language_tokens(label text) returns text
language sql immutable as $$
  with tokens as (
    select regexp_split_to_table(lower(translate(label,
      'ČčŠšŘřŽžÝýÁáÉéÍíĚěŤťŇňÚúŮůÓó','CcSsRrZzYyAaEeIiEeTtNnUuUuOo')), '[^a-zA-Z]+') word
  ), mapped as (
    select case
      when word ~ '^(cz|cs|cze|czech|cesk[aye]|cestina)$' then 'cs'
      when word ~ '^(en|eng|english|anglick[aye]|anglictina)$' then 'en'
      when word ~ '^(sk|slovak|slovensk[aye]|slovenstina)$' then 'sk'
      when word ~ '^(de|ger|german|nemeck[aye]|nemcina)$' then 'de'
      when word ~ '^(pl|polish|polsk[aye]|polstina)$' then 'pl'
      when word ~ '^(fr|french|francouzsk[aye]|francouzstina)$' then 'fr'
      when word ~ '^(es|spanish|spanelsk[aye]|spanelstina)$' then 'es'
      when word ~ '^(it|italian|italsk[aye]|italstina)$' then 'it'
    end code from tokens
  )
  select string_agg(distinct code,'-' order by code) from mapped
$$;

create or replace function language_of(params jsonb, title text)
returns text language plpgsql immutable as $$
declare labels text; detected text;
begin
  select string_agg(item->>'value',',') into labels
  from jsonb_array_elements(case when jsonb_typeof(params)='array' then params else '[]' end) item
  where lower(trim(item->>'label')) ~ '^([0-9]+[.]? *)?jazyk( hry(/pravidel)?)?$';
  if lower(labels) ~ 'bez textu|jazykově nezávisl|language independent' then return 'zxx'; end if;
  detected := offer_history.language_tokens(labels);
  if detected is not null then return detected; end if;
  return coalesce(offer_history.language_tokens(substring(title from
    '(?i)(?:^|[ (/-])((?:cz|cs|en|eng|sk|pl|de|fr|es|it|english|czech)(?:[/+, -]+(?:cz|cs|en|eng|sk|pl|de|fr|es|it))*)[)]? *$')), 'und');
end $$;

create or replace function identify(s payload) returns bigint
language plpgsql set search_path=offer_history,public as $$
declare lang text := language_of(s.supplementary_parameters,s.product_name_original);
  source_id bigint;
begin
  select offer_id into source_id from source_offer where seller=s.seller
    and product_code=s.product_code and raw_slug=s.product_name_normalized and language_key=lang;
  if found then return source_id; end if;
  insert into source_offer(seller,product_code,raw_slug,language_key,evidence)
  values(s.seller,s.product_code,s.product_name_normalized,lang,
    case when lang='und' then 'No confirmed game language' else 'Game attribute or title suffix' end)
  on conflict (seller,product_code,raw_slug,language_key) do update set evidence=excluded.evidence
  returning offer_id into source_id;
  return source_id;
end $$;
reset search_path;
