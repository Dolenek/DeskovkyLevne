package catalog

import (
	"strings"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestCardQuery(t *testing.T) {
	filters := Filters{Cards: true, Sort: "recommended", Query: "Žlutá hra", Limit: 24, Offset: 24}
	sql, params := buildRowsQuery(defaultSummaryRelation, filters)
	for _, fragment := range []string{"suggestion_title = $3", "is_available and latest_price is not null", "seller_count desc", "limit $4 offset $5", "gameLanguage"} {
		if !strings.Contains(sql, fragment) {
			t.Fatalf("missing %s: %s", fragment, sql)
		}
	}
	if params[2] != "zluta hra" || strings.Contains(sql, "coalesce(price_points") {
		t.Fatal(sql, params)
	}
}

func TestLowPriceFilterRequiresSellerAwareState(t *testing.T) {
	filters := Filters{Facets: Facets{PriceMovement: "low_30d"}}
	for _, relation := range []string{defaultSummaryRelation, "catalog_slug_state"} {
		where, _ := buildWhere(relation, filters)
		if !strings.Contains(where, "history.seller = listing.offer_seller") {
			t.Fatalf("missing seller match for %s: %s", relation, where)
		}
	}
	where, _ := buildWhere("public.catalog_slug_summary", filters)
	if where != " where false" {
		t.Fatalf("legacy summary must exclude unverifiable lows: %s", where)
	}
}

func TestPriceBoundsJoinOnlyRequiredEvidence(t *testing.T) {
	for _, scenario := range []struct {
		movement string
		drops    bool
		history  bool
	}{
		{"", false, false},
		{"low_30d", false, true},
		{" DECREASED ", true, false},
	} {
		facets := Facets{PriceMovement: scenario.movement, ProductCodes: []string{"stock"}}
		query, args := buildPriceRangeQuery(defaultSummaryRelation, facets)
		if strings.Contains(query, "public.catalog_price_drops") != scenario.drops ||
			strings.Contains(query, "public.catalog_daily_price_history") != scenario.history ||
			!strings.Contains(query, "where currency_code = 'CZK'") || len(args) != 1 {
			t.Errorf("unexpected price bounds for %q: %s %v", scenario.movement, query, args)
		}
	}
}

func checkLowPriceDates(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	_, err := pool.Exec(t.Context(), `
insert into checks values
 ('gap','a','CZK',current_date-2,100,100), ('gap','a','CZK',current_date-29,120,120),
 ('gap','a','CZK',current_date+1,50,50),
 ('rebound','a','CZK',current_date-3,100,100), ('rebound','a','CZK',current_date,100,110),
 ('intraday','a','CZK',current_date-1,90,120), ('intraday','a','CZK',current_date,100,100),
 ('flat','a','CZK',current_date-1,100,100), ('flat','a','CZK',current_date,100,100),
 ('single','a','CZK',current_date,100,100),
 ('expired','a','CZK',current_date-30,120,120), ('expired','a','CZK',current_date,100,100)`)
	if err != nil {
		t.Fatal(err)
	}
	condition := strings.ReplaceAll(lowPriceCondition, "public.catalog_daily_price_history", "pg_temp.checks")
	query := `select ` + condition + ` from (select $1::text as product_name_normalized,
 'a' as offer_seller, 'CZK' as currency_code, 100::numeric as latest_price) listing`
	for _, slug := range []string{"gap", "rebound", "intraday", "flat", "single", "expired", "missing"} {
		var qualifies bool
		err := pool.QueryRow(t.Context(), query, slug).Scan(&qualifies)
		if err != nil || qualifies != (slug == "gap") {
			t.Errorf("%s qualifies=%t, error %v", slug, qualifies, err)
		}
	}
}

func checkCollections(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	ctx := t.Context()
	_, err := pool.Exec(ctx, `
 create temp table checks (canonical_product_id text,seller text,currency_code text,price_date date,min_price numeric,closing_price numeric);
 create temp table fixture_drops as select 'stock'::text as drop_slug,'a'::text as drop_shop, current_date::timestamptz as drop_checked,800 as drop_amount,'CZK'::text as drop_currency,0.2 as drop_ratio,'{"percent":20}'::jsonb as discount;
 update pg_temp.catalog_slug_state set offer_seller='a', latest_scraped_at=current_date, list_price_with_vat=1000 where product_name_normalized='stock';
 insert into checks values
 ('stock','a','CZK',current_date-2,900,900), ('stock','a','CZK',current_date,800,800),
 ('stock','b','CZK',current_date-1,200,200), ('stock','a','EUR',current_date-1,10,10),
 ('stock','a','CZK',current_date-30,300,300), ('popular','a','EUR',current_date,24.78,24.78);`)
	if err != nil {
		t.Fatal(err)
	}
	for _, scenario := range []struct{ sort, movement, want string }{
		{"discount", "decreased", "stock"}, {"recommended", "low_30d", "stock"},
		{"newest", "", "popular"}, {"recommended", "", "popular"},
	} {
		filters := Filters{
			Facets: Facets{PriceMovement: scenario.movement, Availability: "available"},
			Cards:  true, Sort: scenario.sort, Limit: 1,
		}
		checkCollectionPage(t, pool, filters, scenario.want)
		filters.OmitTotal = true
		checkCollectionPage(t, pool, filters, scenario.want)
	}
	checkCollectionBounds(t, pool)
}

func checkCollectionBounds(t *testing.T, pool *pgxpool.Pool) {
	t.Helper()
	for _, movement := range []string{"decreased", "low_30d"} {
		facets := Facets{PriceMovement: movement}
		query, args := buildPriceRangeQuery("catalog_slug_state", facets)
		query = strings.ReplaceAll(query, "public.catalog_price_drops", "pg_temp.fixture_drops")
		query = strings.ReplaceAll(query, "public.catalog_daily_price_history", "pg_temp.checks")
		var lowest, highest float64
		err := pool.QueryRow(t.Context(), query, args...).Scan(&lowest, &highest)
		if err != nil || lowest != 800 || highest != 800 {
			t.Errorf("%s: expected only the stock offer, got %v to %v, error %v", movement, lowest, highest, err)
		}
	}
}

func checkCollectionPage(t *testing.T, pool *pgxpool.Pool, filters Filters, want string) {
	t.Helper()
	query, params := buildRowsQuery("catalog_slug_state", filters)
	query = strings.ReplaceAll(query, "public.catalog_price_drops", "pg_temp.fixture_drops")
	query = strings.ReplaceAll(query, "public.catalog_daily_price_history", "pg_temp.checks")
	rows, err := pool.Query(t.Context(), query, params...)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	products, total, err := collectRows(rows)
	if err != nil || len(products) != 1 || *products[0].ProductNameNormalized != want {
		t.Fatalf("%+v: expected %s, got %v %+v", filters, want, err, products)
	}
	if (total == 0) != filters.OmitTotal {
		t.Fatalf("%+v: unexpected total %d", filters, total)
	}
}
