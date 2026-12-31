package http

import (
	"context"

	"golang.org/x/sync/singleflight"
	"tlamasite/apps/api-go/internal/cache"
	"tlamasite/apps/api-go/internal/catalog"
	"tlamasite/apps/api-go/internal/config"
	"tlamasite/apps/api-go/internal/snapshots"
)

type catalogRepository interface {
	FetchFeatured(context.Context, []string, int) ([]catalog.FeaturedRow, error)
	Fetch(context.Context, catalog.Filters) ([]catalog.Row, int64, error)
	FetchOverview(context.Context) (catalog.Overview, error)
	Search(context.Context, string, string, []string, int) ([]catalog.SuggestionRow, error)
	FetchPriceRange(context.Context, catalog.Facets) (catalog.PriceRange, error)
}

type snapshotRepository interface {
	BySlug(context.Context, string, int) (snapshots.ProductDetail, error)
	RecentDiscounts(context.Context, int) ([]snapshots.RecentDiscount, error)
	Ping(context.Context) error
}

type Service struct {
	catalogRepo  catalogRepository
	snapshotRepo snapshotRepository
	cacheClient  cache.Client
	cacheOptions config.CacheOptions
	requests     singleflight.Group
}

func NewService(
	catalogRepo catalogRepository,
	snapshotRepo snapshotRepository,
	cacheClient cache.Client,
	options config.CacheOptions,
) *Service {
	return &Service{
		catalogRepo:  catalogRepo,
		snapshotRepo: snapshotRepo,
		cacheClient:  cacheClient,
		cacheOptions: options,
	}
}

type catalogResponse struct {
	Rows  []catalog.Row `json:"rows"`
	Total int64         `json:"total"`
}

type rowsResponse[Row any] struct {
	Rows []Row `json:"rows"`
}

type productDetailCacheResponse struct {
	Detail snapshots.ProductDetail `json:"detail"`
}

type priceRangeResponse struct {
	Row catalog.PriceRange `json:"row"`
}
