package catalog

import (
	"strings"
	"testing"
)

func TestFeaturedQuery(t *testing.T) {
	query, args := buildFeaturedQuery(defaultSummaryRelation, []string{"code"}, 100)
	for _, part := range []string{"is_available = true", "latest_price is not null", "product_code = any($1::text[])", "order by random() limit $2"} {
		if !strings.Contains(query, part) {
			t.Errorf("missing %s in %s", part, query)
		}
	}
	if len(args) != 2 || args[1] != 100 || strings.Contains(query, "count(*)") {
		t.Fatalf("unexpected query %s %#v", query, args)
	}
}

func TestCatalogProjectsOfferSellerOnlyOnCanonicalRelation(t *testing.T) {
	for relation, projection := range map[string]string{
		defaultSummaryRelation:        "offer_seller as offer_seller",
		"public.catalog_slug_summary": "null::text as offer_seller",
	} {
		query, _ := buildRowsQuery(relation, "", nil, Filters{Limit: 12})
		if !strings.Contains(query, projection) {
			t.Fatalf("missing %s in %s", projection, query)
		}
	}
}
