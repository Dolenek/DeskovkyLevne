package http

import (
	"context"
	"net/http"
	"unicode/utf8"

	"github.com/go-chi/chi/v5"
	"tlamasite/apps/api-go/internal/catalog"
	"tlamasite/apps/api-go/internal/snapshots"
)

type serviceContract interface {
	Featured(context.Context, []string) ([]catalog.FeaturedRow, error)
	Catalog(ctx context.Context, filters catalog.Filters) ([]catalog.Row, int64, error)
	CatalogOverview(ctx context.Context) (catalog.Overview, error)
	Search(ctx context.Context, query string, availability string, productCodes []string, limit int) ([]catalog.SuggestionRow, error)
	ProductDetail(ctx context.Context, slug string, historyPoints int) (snapshots.ProductDetail, error)
	RecentDiscounts(ctx context.Context, limit int) ([]snapshots.RecentDiscount, error)
	PriceRange(ctx context.Context, filters catalog.Facets) (catalog.PriceRange, error)
	Ready(ctx context.Context) error
}

type BuildInfo struct {
	Version string `json:"version"`
	Commit  string `json:"commit"`
	BuiltAt string `json:"built_at"`
}

type Handler struct {
	service     serviceContract
	maxPageSize int
	buildInfo   BuildInfo
}

func NewHandler(service serviceContract, maxPageSize int, buildInfo ...BuildInfo) *Handler {
	resolvedBuildInfo := BuildInfo{Version: "development", Commit: "unknown", BuiltAt: "unknown"}
	if len(buildInfo) > 0 {
		resolvedBuildInfo = buildInfo[0]
	}
	return &Handler{service: service, maxPageSize: maxPageSize, buildInfo: resolvedBuildInfo}
}

func (h *Handler) Health(w http.ResponseWriter, r *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (h *Handler) Ready(w http.ResponseWriter, r *http.Request) {
	if err := h.service.Ready(r.Context()); err != nil {
		writeErrorCode(w, r, http.StatusServiceUnavailable, "not_ready", "service is not ready")
		return
	}
	writeJSON(w, http.StatusOK, map[string]string{"status": "ready"})
}

func (h *Handler) Version(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, h.buildInfo)
}

func (h *Handler) Catalog(w http.ResponseWriter, r *http.Request) {
	filters, err := parseCatalogFilters(r.URL.Query(), h.maxPageSize)
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	rows, total, err := h.service.Catalog(r.Context(), filters)
	response := map[string]any{"rows": rows, "limit": filters.Limit, "offset": filters.Offset}
	if !filters.OmitTotal {
		response["total"] = total
		response["total_estimate"] = total
	}
	writePublicResult(w, r, 60, 120, err, response)
}

func (h *Handler) CatalogOverview(w http.ResponseWriter, r *http.Request) {
	overview, err := h.service.CatalogOverview(r.Context())
	writePublicResult(w, r, 60, 120, err, overview)
}

func (h *Handler) SearchSuggest(w http.ResponseWriter, r *http.Request) {
	values := r.URL.Query()
	query, err := validateSearchQuery(values.Get("q"))
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	if utf8.RuneCountInString(query) < 2 {
		writeJSON(w, http.StatusOK, map[string]any{"rows": []any{}})
		return
	}
	availability, err := parseOptionalEnum(values, "availability")
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	productCodes, err := parseProductCodes(values.Get("product_codes"))
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	limit, err := parseBoundedInt(values, "limit", 60, h.maxPageSize)
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	rows, err := h.service.Search(r.Context(), query, availability, productCodes, limit)
	writePublicResult(w, r, 30, 60, err, map[string]any{"rows": rows})
}

func (h *Handler) ProductDetail(w http.ResponseWriter, r *http.Request) {
	slug, err := validateProductSlug(chi.URLParam(r, "slug"))
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	historyPoints, err := parseProductHistoryPoints(r.URL.Query())
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	detail, err := h.service.ProductDetail(r.Context(), slug, historyPoints)
	writePublicResult(w, r, 60, 300, err, detail)
}

func (h *Handler) RecentDiscounts(w http.ResponseWriter, r *http.Request) {
	limit, err := parseBoundedInt(r.URL.Query(), "limit", 10, maxDiscountResults)
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	rows, err := h.service.RecentDiscounts(r.Context(), limit)
	writePublicResult(w, r, 30, 60, err, map[string]any{"rows": rows})
}

func (h *Handler) PriceRange(w http.ResponseWriter, r *http.Request) {
	filters, err := parsePriceRangeFilters(r.URL.Query())
	if err != nil {
		writeValidationError(w, r, err)
		return
	}
	row, err := h.service.PriceRange(r.Context(), filters)
	writePublicResult(w, r, 120, 180, err, row)
}

func (h *Handler) FilterOptions(w http.ResponseWriter, r *http.Request) {
	writePublicResult(w, r, 600, 600, nil, filterOptions)
}
