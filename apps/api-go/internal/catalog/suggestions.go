package catalog

import "fmt"

// Edition labels can turn an exact title into a prefix. Rank the original
// product URL and its siblings before expansions of the same game.
const suggestionSelect = `
select
  product_code, product_name, product_name_normalized, product_name_search,
  currency_code, availability_label, latest_price::double precision,
  hero_image_url, coalesce(gallery_image_urls, '{}'::text[]),
  %s as seller_count, coalesce(category_tags, '{}'::text[]), metadata->>'gameLanguage'
from %s catalog_summary
cross join lateral (
  select %s as title, replace($%d, ' ', '-') as requested_slug
) normalized
%s
order by
  case when normalized.title = $%d or product_name_normalized = normalized.requested_slug then 0
       when metadata->'languageVariants' @> jsonb_build_array(
         jsonb_build_object('slug', normalized.requested_slug)) then 1
       when starts_with(normalized.title, $%d) then 2
       else 3 end,
  is_available desc nulls last, seller_count desc,
  product_name asc, product_name_normalized asc
limit $%d;`

const legacySellerCount = `greatest(1, (
  select count(distinct seller_state.seller)::integer
  from public.catalog_slug_seller_state seller_state
  where seller_state.product_name_normalized = catalog_summary.product_name_normalized
))`

func normalizedTitle(relation string) string {
	if relation == defaultSummaryRelation || relation == "catalog_slug_state" {
		return "suggestion_title"
	}
	return "trim(regexp_replace(lower(public.unaccent(product_name)), '[^a-z0-9]+', ' ', 'g'))"
}

func buildSearchQuery(relation, whereSQL string, args []any, normalizedQuery string, limit int) (string, []any) {
	count := legacySellerCount
	title := normalizedTitle(relation)
	if relation == defaultSummaryRelation || relation == "catalog_slug_state" {
		count = "coalesce(seller_count, 1)"
	}
	position := len(args) + 1
	query := fmt.Sprintf(suggestionSelect, count, relation, title, position, whereSQL, position, position, position+1)
	return query, append(append([]any{}, args...), normalizedQuery, limit)
}
