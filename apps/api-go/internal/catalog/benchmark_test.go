package catalog

import (
	"os"
	"testing"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// Use a populated, isolated catalog. The normal integration fixture is too
// small to exercise sorts, count windows and repeated history lookups.
func benchmarkRepository(b *testing.B) *Repository {
	b.Helper()
	dsn := os.Getenv("TEST_CATALOG_DATABASE_URL")
	if dsn == "" {
		b.Skip("requires isolated migrated PostgreSQL")
	}
	config, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		b.Fatal(err)
	}
	config.ConnConfig.DefaultQueryExecMode = pgx.QueryExecModeSimpleProtocol
	config.ConnConfig.RuntimeParams["default_transaction_read_only"] = "on"
	pool, err := pgxpool.NewWithConfig(b.Context(), config)
	if err != nil {
		b.Fatal(err)
	}
	b.Cleanup(pool.Close)
	return NewRepository(pool, defaultSummaryRelation)
}

func BenchmarkCatalogPages(b *testing.B) {
	repo := benchmarkRepository(b)
	available := Facets{Availability: "available"}
	lows := Facets{Availability: "available", PriceMovement: "low_30d"}
	for _, scenario := range []struct {
		name    string
		filters Filters
	}{
		{"Grid", Filters{Cards: true, Sort: "recommended", Limit: 24}},
		{"Price", Filters{Cards: true, Sort: "price_asc", Facets: available, Limit: 24}},
		{"Newest", Filters{Cards: true, Sort: "newest", Facets: available, Limit: 5}},
		{"Lows", Filters{Cards: true, Sort: "recommended", Facets: lows, Limit: 5}},
		{"LowsPreview", Filters{Cards: true, Sort: "recommended", Facets: lows, Limit: 5, OmitTotal: true}},
	} {
		b.Run(scenario.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				rows, total, err := repo.Fetch(b.Context(), scenario.filters)
				if err != nil || len(rows) == 0 || (!scenario.filters.OmitTotal && total < int64(len(rows))) {
					b.Fatalf("expected a populated page, got %d of %d, error %v", len(rows), total, err)
				}
			}
		})
	}
}

func BenchmarkCatalogPriceRange(b *testing.B) {
	repo := benchmarkRepository(b)
	for _, scenario := range []struct {
		name   string
		facets Facets
	}{
		{"All", Facets{}},
		{"Available", Facets{Availability: "available"}},
		{"Lows", Facets{Availability: "available", PriceMovement: "low_30d"}},
	} {
		b.Run(scenario.name, func(b *testing.B) {
			b.ReportAllocs()
			for b.Loop() {
				bounds, err := repo.FetchPriceRange(b.Context(), scenario.facets)
				if err != nil || bounds.MinPrice == nil || bounds.MaxPrice == nil || *bounds.MinPrice > *bounds.MaxPrice {
					b.Fatalf("expected populated CZK bounds, got %+v, error %v", bounds, err)
				}
			}
		})
	}
}
