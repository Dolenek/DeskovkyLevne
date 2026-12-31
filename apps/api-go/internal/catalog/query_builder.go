package catalog

import (
	"fmt"
	"regexp"
	"strings"
	"unicode"

	"golang.org/x/text/unicode/norm"
)

var searchTokenSeparatorPattern = regexp.MustCompile(`[^a-z0-9]+`)

func buildRowsQuery(relation string, filters Filters) (string, []any) {
	candidates, orderSQL, rowArgs := catalogCandidates(relation, filters)
	if filters.RandomSeed != nil {
		rowArgs = append(rowArgs, *filters.RandomSeed)
		orderSQL = fmt.Sprintf(
			"md5(coalesce(product_name_normalized, product_name, product_code, '') || ':' || $%d::text) asc, product_name_normalized asc",
			len(rowArgs),
		)
	} else if filters.Sort == "recommended" {
		if title := normalizeSearchQuery(filters.Query); title != "" {
			rowArgs = append(rowArgs, title)
			orderSQL = titleRank(relation, len(rowArgs)) + orderSQL
		}
	}
	paging := fmt.Sprintf("limit $%d offset $%d", len(rowArgs)+1, len(rowArgs)+2)
	query := catalogPageSQL(relation, candidates, orderSQL, paging, filters)
	return query, append(rowArgs, filters.Limit, filters.Offset)
}

func catalogPageSQL(relation, candidates, orderSQL, paging string, filters Filters) string {
	total := "count(*) over() as total_count"
	if filters.OmitTotal {
		total = "0::bigint as total_count"
	}
	matches := total + " from " + candidates + "\norder by " + orderSQL + "\n" + paging
	if !isCatalogState(relation) {
		return catalogProjection(filters.Cards, "null::text") + matches + ";"
	}

	// Only the canonical state guarantees one row per slug. Keep bulky fields
	// out of the count window and sort, then restore order after the key lookup.
	return `with page as (
 select product_name_normalized as page_slug, ` + matches + `
)
` + catalogProjection(filters.Cards, "offer_seller") + `page.total_count
from ` + listings(relation) + `
join page on page.page_slug = listing.product_name_normalized
order by ` + orderSQL + ";"
}

func buildPriceRangeQuery(relation string, facets Facets) (string, []any) {
	where, args := buildWhere(relation, Filters{Facets: facets})
	source := relation + " listing"
	if strings.EqualFold(strings.TrimSpace(facets.PriceMovement), "decreased") {
		source = listings(relation)
	}

	// Without an aggregate FILTER or an unnecessary join, PostgreSQL can
	// find each bound from one end of the price index. An empty first scan
	// needs no reverse scan, which can otherwise repeat every history check.
	query := `select min(latest_price)::double precision,
 case when min(latest_price) is not null then max(latest_price)::double precision end
from (select latest_price, currency_code from ` + source + where + `) offers
where currency_code = 'CZK';`
	return query, args
}

const catalogRowsSelect = `
select
  product_code,
  product_name,
  product_name_normalized,
  product_name_search,
  currency_code,
  availability_label,
  stock_status_label,
  latest_price::double precision,
  previous_price::double precision,
  first_price::double precision,
  list_price_with_vat::double precision,
  source_url,
  latest_scraped_at::text,
  hero_image_url,
  coalesce(gallery_image_urls, '{}'::text[]),
  short_description,
  coalesce(supplementary_parameters, '[]'::jsonb),
  coalesce(metadata, '{}'::jsonb),
  %s as offer_seller,
  coalesce(price_points, '[]'::jsonb),
  coalesce(category_tags, '{}'::text[]),
  coalesce(seller_count, 1), drops.discount, `

func buildWhere(relation string, filters Filters) (string, []any) {
	clauses := make([]string, 0, 8)
	args := make([]any, 0, 8)
	add := func(condition string) {
		if condition != "" {
			clauses = append(clauses, condition)
		}
	}
	switch strings.ToLower(strings.TrimSpace(filters.Availability)) {
	case "available":
		add("is_available = true")
	case "preorder":
		add("is_preorder = true")
	}
	appendPriceClauses(&clauses, &args, filters.MinPrice, filters.MaxPrice)
	add(buildCategoryClause(&args, filters.Categories))
	add(buildRangeClause(filters.PlayerRanges, playerRanges))
	add(buildRangeClause(filters.PlaytimeRanges, playtimeRanges))
	add(buildAgeClause(&args, filters.AgeRatings))
	if len(filters.ProductCodes) > 0 {
		args = append(args, filters.ProductCodes)
		add(fmt.Sprintf("product_code = any($%d::text[])", len(args)))
	}
	add(priceMovementClause(relation, filters.PriceMovement))
	add(buildSearchClause(&args, filters.Query))
	if len(clauses) == 0 {
		return "", args
	}
	return " where " + strings.Join(clauses, " and "), args
}

func appendPriceClauses(clauses *[]string, args *[]any, minPrice *float64, maxPrice *float64) {
	if minPrice != nil || maxPrice != nil {
		*clauses = append(*clauses, "currency_code = 'CZK'")
	}
	if minPrice != nil {
		*args = append(*args, *minPrice)
		*clauses = append(*clauses, fmt.Sprintf("latest_price >= $%d", len(*args)))
	}
	if maxPrice != nil {
		*args = append(*args, *maxPrice)
		*clauses = append(*clauses, fmt.Sprintf("latest_price <= $%d", len(*args)))
	}
}

func normalizeSearchQuery(value string) string {
	cleaned := strings.TrimSpace(stripDiacritics(value))
	cleaned = searchTokenSeparatorPattern.ReplaceAllString(strings.ToLower(cleaned), " ")
	return strings.Join(strings.Fields(cleaned), " ")
}

func stripDiacritics(value string) string {
	var builder strings.Builder
	for _, character := range norm.NFD.String(value) {
		if !unicode.Is(unicode.Mn, character) {
			builder.WriteRune(character)
		}
	}
	return builder.String()
}

func buildSearchClause(args *[]any, query string) string {
	tokens := strings.Fields(normalizeSearchQuery(query))
	clauses := make([]string, 0, len(tokens))
	for _, token := range tokens {
		*args = append(*args, "%"+token+"%")
		placeholder := len(*args)
		clauses = append(clauses, fmt.Sprintf(
			"(product_name_search ilike $%d or product_code ilike $%d)",
			placeholder,
			placeholder,
		))
	}
	if len(clauses) == 0 {
		return ""
	}
	return "(" + strings.Join(clauses, " and ") + ")"
}

func catalogOrderSQL(sort string) string {
	const currencies = "latest_price is null, (currency_code = 'CZK') desc nulls last, currency_code collate \"C\" asc nulls last, "
	switch sort {
	case "recommended":
		return recommendedOrder
	case "discount":
		return "drops.drop_ratio desc nulls last, " + recommendedOrder
	case "newest":
		return firstObservationOrder + recommendedOrder
	case "price_asc":
		return currencies + "latest_price::double precision asc nulls last, " + nameOrder
	case "price_desc":
		return currencies + "latest_price::double precision desc nulls last, " + nameOrder
	default:
		return nameOrder
	}
}
