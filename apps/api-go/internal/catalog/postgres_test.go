package catalog

import (
	"context"
	"os"
	"testing"

	"github.com/jackc/pgx/v5/pgxpool"
)

// Use a single session so the repository can read a temporary, isolated catalog.
func TestPostgresCatalog(t *testing.T) {
	dsn := os.Getenv("TEST_CATALOG_DATABASE_URL")
	if dsn == "" {
		t.Skip("requires isolated migrated PostgreSQL")
	}
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatal(err)
	}
	config.MaxConns = 1
	ctx := t.Context()
	pool, err := pgxpool.NewWithConfig(ctx, config)
	if err != nil {
		t.Fatal(err)
	}
	defer pool.Close()
	seedTestCatalog(t, ctx, pool)
	repo := NewRepository(pool, "catalog_slug_state")
	checkSuggestionRanking(t, ctx, repo)
	checkPriceCurrencies(t, ctx, repo)
	checkCollections(t, pool)
	checkCatalogPages(t, repo)
	checkLowPriceDates(t, pool)
	checkFeaturedPool(t, pool, repo)
	checkFilteredPriceBounds(t, repo)
}

func checkFilteredPriceBounds(t *testing.T, repo *Repository) {
	t.Helper()
	facets := Facets{Availability: "available", ProductCodes: []string{"code-stock", "code-exact", "code-popular"}}
	bounds, err := repo.FetchPriceRange(t.Context(), facets)
	if err != nil || bounds.MinPrice == nil || bounds.MaxPrice == nil || *bounds.MinPrice != 800 || *bounds.MaxPrice != 800 {
		t.Fatalf("expected the in-stock CZK price, got %+v, error %v", bounds, err)
	}
	for _, codes := range [][]string{{"code-popular"}, {"code-prefix"}, {"missing"}} {
		bounds, err := repo.FetchPriceRange(t.Context(), Facets{ProductCodes: codes})
		if err != nil || bounds.MinPrice != nil || bounds.MaxPrice != nil {
			t.Errorf("expected empty bounds for %v, got %+v, error %v", codes, bounds, err)
		}
	}
}

func checkFeaturedPool(t *testing.T, pool *pgxpool.Pool, repo *Repository) {
	t.Helper()
	_, err := pool.Exec(t.Context(), `
insert into pg_temp.catalog_slug_state (product_name_normalized, product_code, is_available, is_preorder, category_tags, updated_at)
values ('unpriced', 'code-unpriced', true, false, '{}', now())`)
	if err != nil {
		t.Fatal(err)
	}
	codes := []string{"code-stock", "code-exact", "code-unpriced"}
	poolRows, err := repo.FetchFeatured(t.Context(), codes, 100)
	if err != nil || len(poolRows) != 1 || poolRows[0].Slug != "stock" || poolRows[0].LatestPrice != 800 {
		t.Fatalf("filtered pool: %+v, error %v", poolRows, err)
	}
	rows, err := repo.FetchFeatured(t.Context(), nil, 2)
	if err != nil || len(rows) != 2 || rows[0].Slug == rows[1].Slug {
		t.Fatalf("expected two distinct products, got %+v, error %v", rows, err)
	}
}

func checkCatalogPages(t *testing.T, repo *Repository) {
	t.Helper()
	for _, cards := range []bool{false, true} {
		filters := Filters{
			Facets: Facets{Availability: "available"}, Query: "game",
			Cards: cards, Sort: "recommended", Offset: 1, Limit: 2,
		}
		rows, total, err := repo.Fetch(t.Context(), filters)
		if err != nil || len(rows) != 2 || total != 3 {
			t.Fatalf("cards=%t: %d rows, total %d, error %v", cards, len(rows), total, err)
		}
		for position, slug := range []string{"alias", "stock"} {
			row := rows[position]
			if *row.ProductNameNormalized != slug || (row.ProductNameSearch == nil) != cards {
				t.Fatalf("cards=%t: expected %s at position %d, got %+v", cards, slug, position, row)
			}
		}
		filters.Offset = 3
		rows, total, err = repo.Fetch(t.Context(), filters)
		if err != nil || len(rows) != 0 || total != 3 {
			t.Fatalf("cards=%t: empty page returned %d rows, total %d, error %v", cards, len(rows), total, err)
		}
	}
}

func seedTestCatalog(t *testing.T, ctx context.Context, pool *pgxpool.Pool) {
	t.Helper()
	_, err := pool.Exec(ctx, `
create temp table catalog_slug_state (like public.catalog_slug_state including generated);
insert into pg_temp.catalog_slug_state
  (product_name_normalized, product_name, product_name_search, is_available, seller_count, currency_code, latest_price, is_preorder, category_tags, updated_at)
select 'slug-' || n, 'A game ' || n, 'a game ' || n, false, 1, 'CZK', 539, false, '{}'::text[], now()
from generate_series(1,300) n
union all values
  ('exact','Gáme!', 'game alias',false,1,'CZK',0,false,'{}'::text[],now()),
  ('prefix','Game edition','game edition',false,1,'CZK',null,false,'{}',now()),
  ('stock','Z game','z game',true,1,'CZK',800,false,'{}',now()),
  ('popular','Y game','y game',true,3,'EUR',24.78,false,'{}',now()),
  ('alias','Different','different game old',true,2,'EUR',2000,false,'{}',now());
update pg_temp.catalog_slug_state set product_code = 'code-' || product_name_normalized;`)
	if err != nil {
		t.Fatal(err)
	}
}

func checkSuggestionRanking(t *testing.T, ctx context.Context, repo *Repository) {
	t.Helper()
	rows, err := repo.Search(ctx, "Gáme!", "", nil, 5)
	if err != nil {
		t.Fatal(err)
	}
	expected := []string{"exact", "prefix", "popular", "alias", "stock"}
	if len(rows) != len(expected) {
		t.Fatalf("got %d suggestions", len(rows))
	}
	for i, slug := range expected {
		if *rows[i].ProductNameNormalized != slug {
			t.Fatalf("row %d: %+v", i, rows[i])
		}
	}
}

func checkPriceCurrencies(t *testing.T, ctx context.Context, repo *Repository) {
	t.Helper()
	bounds, err := repo.FetchPriceRange(ctx, Facets{})
	if err != nil {
		t.Fatal(err)
	}
	if *bounds.MinPrice != 0 || *bounds.MaxPrice != 800 {
		t.Fatalf("wrong bounds %+v", bounds)
	}
	maxPrice := 100.0
	_, count, err := repo.Fetch(ctx, Filters{MaxPrice: &maxPrice, Limit: 10})
	if err != nil || count != 1 {
		t.Fatalf("got %d matches, err %v", count, err)
	}
	for _, sort := range []string{"price_asc", "price_desc"} {
		rows, _, err := repo.Fetch(ctx, Filters{Sort: sort, Limit: 3, Offset: 302})
		if err != nil {
			t.Fatal(err)
		}
		if len(rows) != 3 || *rows[0].CurrencyCode != "EUR" || *rows[1].CurrencyCode != "EUR" || rows[2].LatestPrice != nil {
			t.Fatalf("wrong currency order %s", sort)
		}
	}
}
