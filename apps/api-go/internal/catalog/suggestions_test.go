package catalog

import (
	"strings"
	"testing"
)

func TestSuggestionOrderBeforeLimit(t *testing.T) {
	where, args := buildWhere(defaultSummaryRelation, Filters{Query: "Žlutá hra"})
	query, params := buildSearchQuery(defaultSummaryRelation, where, args, "zluta hra", 60)
	for _, part := range []string{
		"coalesce(seller_count, 1)", "normalized.title = $3", "starts_with(normalized.title, $3)",
		"replace($3, ' ', '-') as requested_slug", "product_name_normalized = normalized.requested_slug",
		"metadata->'languageVariants' @> jsonb_build_array(",
		"is_available desc nulls last, seller_count desc", "product_name asc, product_name_normalized asc\nlimit $4",
	} {
		if !strings.Contains(query, part) {
			t.Fatalf("missing %s in %s", part, query)
		}
	}
	if strings.Contains(query, "count(distinct") || len(params) != 4 || params[2] != "zluta hra" || params[3] != 60 {
		t.Fatalf("unexpected query %s or arguments %v", query, params)
	}
	legacy, _ := buildSearchQuery("public.catalog_slug_summary", where, args, "zluta hra", 60)
	if !strings.Contains(legacy, "count(distinct seller_state.seller)") {
		t.Fatal("missing legacy seller count")
	}
}

func TestPriceFiltersOnlyCompareCrowns(t *testing.T) {
	zero := 0.0
	for _, filters := range []Filters{{MinPrice: &zero}, {MaxPrice: &zero}, {MinPrice: &zero, MaxPrice: &zero}} {
		where, _ := buildWhere(defaultSummaryRelation, filters)
		if strings.Count(where, "currency_code = 'CZK'") != 1 {
			t.Fatal(where)
		}
	}
	if where, _ := buildWhere(defaultSummaryRelation, Filters{}); where != "" {
		t.Fatal(where)
	}
}
