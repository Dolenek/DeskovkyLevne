package catalog

import "fmt"

// Keep aliases in the token filter, but rank the displayed title independently.
const suggestionSelect = `
select
  product_code, product_name, product_name_normalized, product_name_search,
  currency_code, availability_label, latest_price::double precision,
  hero_image_url, coalesce(gallery_image_urls, '{}'::text[]),
  %s as seller_count, coalesce(category_tags, '{}'::text[])
from %s catalog_summary
cross join lateral (
  select %s as title
) normalized
%s
order by
  case when normalized.title = $%d then 0
       when starts_with(normalized.title, $%d) then 1
       else 2 end,
  is_available desc nulls last, seller_count desc,
  product_name asc, product_name_normalized asc
limit $%d;`

const legacySellerCount = `greatest(1, (
  select count(distinct seller_state.seller)::integer
  from public.catalog_slug_seller_state seller_state
  where seller_state.product_name_normalized = catalog_summary.product_name_normalized
))`

func buildSearchQuery(relation, whereSQL string, args []any, normalizedQuery string, limit int) (string, []any) {
	count := legacySellerCount
	title := "trim(regexp_replace(lower(public.unaccent(product_name)), '[^a-z0-9]+', ' ', 'g'))"
	if relation == defaultSummaryRelation || relation == "catalog_slug_state" {
		count = "coalesce(seller_count, 1)"
		title = "suggestion_title"
	}
	position := len(args) + 1
	query := fmt.Sprintf(suggestionSelect, count, relation, title, whereSQL, position, position, position+1)
	return query, append(append([]any{}, args...), normalizedQuery, limit)
}
