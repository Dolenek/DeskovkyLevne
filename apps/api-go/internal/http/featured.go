package http

import (
	"context"
	"math/rand/v2"
	"net/http"
	"time"

	"tlamasite/apps/api-go/internal/catalog"
)

const (
	featuredPoolSize      = 100
	featuredSelectionSize = 12
	featuredLifetime      = 5 * time.Minute
)

func (s *Service) Featured(ctx context.Context, productCodes []string) ([]catalog.FeaturedRow, error) {
	key := "featured:codes=" + encodedJoin(productCodes)
	pool, err := fetchCached(ctx, s, "featured", key, featuredLifetime,
		func(loadContext context.Context) ([]catalog.FeaturedRow, error) {
			return s.catalogRepo.FetchFeatured(loadContext, productCodes, featuredPoolSize)
		})
	if err != nil {
		return nil, err
	}
	// A concurrent miss can share the same slice. Shuffle indices only.
	indices := rand.Perm(len(pool))
	selection := make([]catalog.FeaturedRow, min(featuredSelectionSize, len(pool)))
	for position := range selection {
		selection[position] = pool[indices[position]]
	}
	return selection, nil
}

func (h *Handler) Featured(w http.ResponseWriter, r *http.Request) {
	codes, validationErr := parseProductCodes(r.URL.Query().Get("product_codes"))
	if validationErr != nil {
		writeValidationError(w, r, validationErr)
		return
	}
	rows, err := h.service.Featured(r.Context(), codes)
	if err != nil {
		writeServiceError(w, r, err)
		return
	}
	w.Header().Set("Cache-Control", "no-store")
	writeJSON(w, http.StatusOK, map[string]any{"rows": rows})
}
