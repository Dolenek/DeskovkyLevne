package http

import (
	"context"
	"errors"
	"fmt"
	"net/http/httptest"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"tlamasite/apps/api-go/internal/catalog"
)

func (f *fakeService) Featured(context.Context, []string) ([]catalog.FeaturedRow, error) {
	return []catalog.FeaturedRow{}, nil
}

func (r *fakeCatalogRepository) FetchFeatured(ctx context.Context, codes []string, limit int) ([]catalog.FeaturedRow, error) {
	return r.fetchFeatured(ctx, codes, limit)
}

func featuredPoolRepository(t *testing.T, loads *atomic.Int32) *fakeCatalogRepository {
	return &fakeCatalogRepository{fetchFeatured: func(_ context.Context, codes []string, limit int) ([]catalog.FeaturedRow, error) {
		loads.Add(1)
		if limit != 100 {
			t.Errorf("pool size %d", limit)
		}
		rows := make([]catalog.FeaturedRow, limit)
		for i := range rows {
			rows[i].Slug = fmt.Sprintf("game-%d", i)
		}
		return rows, nil
	}}
}

func TestFeaturedSharesPoolAcrossVisits(t *testing.T) {
	var loads atomic.Int32
	cache := newRecordingCache()
	service := newTestService(featuredPoolRepository(t, &loads), nil, cache)
	var visits sync.WaitGroup
	for i := range 100 {
		visits.Go(func() {
			codes := [][]string{{"A", "B"}, {"B", "A"}}[i%2]
			rows, err := service.Featured(t.Context(), codes)
			seen := map[string]bool{}
			for _, row := range rows {
				seen[row.Slug] = true
			}
			if err != nil || len(rows) != 12 || len(seen) != 12 {
				t.Errorf("selection %v, error %v", rows, err)
			}
		})
	}
	visits.Wait()
	if loads.Load() != 1 || cache.setCalls != 1 || cache.lastTTL != 5*time.Minute {
		t.Fatalf("loads %d, sets %d, ttl %s", loads.Load(), cache.setCalls, cache.lastTTL)
	}
	if _, err := service.Featured(t.Context(), nil); err != nil || loads.Load() != 2 {
		t.Fatal("different allowlist reused the pool")
	}
	clear(cache.values)
	if _, err := service.Featured(t.Context(), nil); err != nil || loads.Load() != 3 {
		t.Fatal("expired pool was not rebuilt")
	}
}

func TestFeaturedHTTPWithoutRedis(t *testing.T) {
	cache := newRecordingCache()
	cache.getError = errors.New("offline")
	cache.setError = cache.getError
	repo := &fakeCatalogRepository{fetchFeatured: func(_ context.Context, codes []string, _ int) ([]catalog.FeaturedRow, error) {
		if strings.Join(codes, ",") != "ABC" {
			t.Errorf("allowlist %v", codes)
		}
		return []catalog.FeaturedRow{{Slug: "alpha"}}, nil
	}}
	handler := NewHandler(newTestService(repo, nil, cache), 200)
	request := func(code string) *httptest.ResponseRecorder {
		response := httptest.NewRecorder()
		handler.Featured(response, httptest.NewRequest("GET", "/api/v1/catalog/featured?product_codes="+code, nil))
		return response
	}
	response := request("ABC")
	if response.Code != 200 || response.Header().Get("Cache-Control") != "no-store" || strings.Count(response.Body.String(), "alpha") != 1 {
		t.Fatal(response)
	}
	if request(strings.Repeat("x", 121)).Code != 400 {
		t.Error("accepted invalid product code")
	}
}

func TestFeaturedEmptyPool(t *testing.T) {
	repo := &fakeCatalogRepository{fetchFeatured: func(context.Context, []string, int) ([]catalog.FeaturedRow, error) { return nil, nil }}
	selection, err := newTestService(repo, nil, nil).Featured(t.Context(), nil)
	if err != nil || selection == nil || len(selection) != 0 {
		t.Fatalf("expected empty array, got %#v %v", selection, err)
	}
}
