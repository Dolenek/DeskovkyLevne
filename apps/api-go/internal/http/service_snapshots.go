package http

import (
	"context"
	"fmt"

	"tlamasite/apps/api-go/internal/snapshots"
)

func (s *Service) ProductDetail(ctx context.Context, slug string, historyPoints int) (snapshots.ProductDetail, error) {
	key := productCacheKey(slug, historyPoints)
	result, err := fetchCached(ctx, s, "product", key, s.cacheOptions.ProductTTL,
		func(loadCtx context.Context) (productDetailCacheResponse, error) {
			detail, err := s.snapshotRepo.BySlug(loadCtx, slug, historyPoints)
			return productDetailCacheResponse{Detail: detail}, err
		})
	return result.Detail, err
}

func (s *Service) RecentDiscounts(ctx context.Context, limit int) ([]snapshots.RecentDiscount, error) {
	key := fmt.Sprintf("discounts:%d", limit)
	result, err := fetchCached(ctx, s, "discounts", key, s.cacheOptions.DiscountsTTL,
		func(loadCtx context.Context) (rowsResponse[snapshots.RecentDiscount], error) {
			rows, err := s.snapshotRepo.RecentDiscounts(loadCtx, limit)
			return rowsResponse[snapshots.RecentDiscount]{Rows: rows}, err
		})
	return result.Rows, err
}

func (s *Service) Ready(ctx context.Context) error {
	return s.snapshotRepo.Ping(ctx)
}
