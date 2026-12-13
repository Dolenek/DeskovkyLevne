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
	repo := NewRepository(pool, RepositoryOptions{SummaryRelation: "catalog_slug_state"})
	checkSuggestionRanking(t, ctx, repo)
	checkPriceCurrencies(t, ctx, repo)
	checkCollections(t, pool)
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
  ('alias','Different','different game old',true,2,'EUR',2000,false,'{}',now());`)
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
	bounds, err := repo.FetchPriceRange(ctx, PriceRangeFilters{})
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
