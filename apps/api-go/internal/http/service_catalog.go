package http

import (
	"context"

	"tlamasite/apps/api-go/internal/catalog"
)

func (s *Service) Catalog(ctx context.Context, filters catalog.Filters) ([]catalog.Row, int64, error) {
	if filters.RandomSeed != nil {
		return s.catalogRepo.Fetch(ctx, filters)
	}

	page, err := fetchCached(ctx, s, "catalog", catalogCacheKey(filters), s.cacheOptions.CatalogTTL,
		func(loadCtx context.Context) (catalogResponse, error) {
			rows, total, err := s.catalogRepo.Fetch(loadCtx, filters)
			return catalogResponse{Rows: rows, Total: total}, err
		})
	return page.Rows, page.Total, err
}

func (s *Service) CatalogOverview(ctx context.Context) (catalog.Overview, error) {
	return fetchCached(ctx, s, "catalog-overview", "catalog-overview", s.cacheOptions.CatalogTTL, s.catalogRepo.FetchOverview)
}

func (s *Service) Search(
	ctx context.Context, query, availability string, productCodes []string, limit int,
) ([]catalog.SuggestionRow, error) {
	key := searchCacheKey(query, availability, productCodes, limit)
	result, err := fetchCached(ctx, s, "search", key, s.cacheOptions.SearchTTL,
		func(loadCtx context.Context) (rowsResponse[catalog.SuggestionRow], error) {
			rows, err := s.catalogRepo.Search(loadCtx, query, availability, productCodes, limit)
			return rowsResponse[catalog.SuggestionRow]{Rows: rows}, err
		})
	return result.Rows, err
}

func (s *Service) PriceRange(ctx context.Context, filters catalog.Facets) (catalog.PriceRange, error) {
	result, err := fetchCached(ctx, s, "price-range", priceRangeCacheKey(filters), s.cacheOptions.PriceRangeTTL,
		func(loadCtx context.Context) (priceRangeResponse, error) {
			row, err := s.catalogRepo.FetchPriceRange(loadCtx, filters)
			return priceRangeResponse{Row: row}, err
		})
	return result.Row, err
}
