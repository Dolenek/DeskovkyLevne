package catalog

import (
	"strings"
	"testing"
)

func TestFeaturedQuery(t *testing.T) {
	query, args := buildFeaturedQuery(defaultSummaryRelation, []string{"code"}, 100)
	pool, products, found := strings.Cut(query, "order by draw limit $2")
	if !found || !strings.Contains(products, "join pool on pool.pool_slug = listing.product_name_normalized") {
		t.Fatal(query)
	}
	for _, part := range []string{"random() as draw", "is_available = true", "latest_price is not null", "product_code = any($1::text[])"} {
		if !strings.Contains(pool, part) {
			t.Errorf("missing %s in %s", part, query)
		}
	}
	if len(args) != 2 || args[1] != 100 || strings.Contains(query, "count(*)") || strings.Contains(pool, "drops") {
		t.Fatalf("unexpected query %s %#v", query, args)
	}
}

func TestFeaturedLegacyRelationSamplesRowsDirectly(t *testing.T) {
	query, args := buildFeaturedQuery("public.catalog_slug_summary", nil, 100)
	if strings.Contains(query, "join pool") || !strings.Contains(query, "order by random() limit $1") || len(args) != 1 {
		t.Fatalf("unexpected query %s %#v", query, args)
	}
}

func TestCatalogProjectsOfferSellerOnlyOnCanonicalRelation(t *testing.T) {
	for relation, projection := range map[string]string{
		defaultSummaryRelation:        "offer_seller as offer_seller",
		"public.catalog_slug_summary": "null::text as offer_seller",
	} {
		query, _ := buildRowsQuery(relation, Filters{Limit: 12})
		if !strings.Contains(query, projection) {
			t.Fatalf("missing %s in %s", projection, query)
		}
	}
}
