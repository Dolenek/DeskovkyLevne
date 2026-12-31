package http

import (
	"fmt"
	"math"
	"net/url"
	"slices"
	"strconv"
	"strings"
	"unicode/utf8"

	"tlamasite/apps/api-go/internal/catalog"
)

const (
	maxHistoryPoints   = 5000
	maxDiscountResults = 100
	maxSearchLength    = 120
	maxCatalogOffset   = 1_000_000
	maxProductCodes    = 200
	maxProductCodeSize = 120
)

var filterOptions = catalog.StaticFilterOptions()

var allowedValues = map[string][]string{
	"categories":     optionValues(filterOptions.Categories),
	"availability":   optionValues(filterOptions.Availability),
	"players":        optionValues(filterOptions.PlayerRanges),
	"playtime":       optionValues(filterOptions.PlaytimeRanges),
	"age":            optionValues(filterOptions.AgeRatings),
	"price_movement": optionValues(filterOptions.PriceMovement),
	"sort":           {"name", "price_asc", "price_desc", "recommended", "discount", "newest"},
	"view":           {"cards"},
	"count":          {"exact", "none"},
}

func optionValues(options []catalog.FilterOption) []string {
	values := make([]string, len(options))
	for i, option := range options {
		values[i] = option.Value
	}
	return values
}

func parseCatalogFilters(values url.Values, maxPageSize int) (catalog.Filters, error) {
	facets, err := parseFacets(values)
	if err != nil {
		return catalog.Filters{}, err
	}
	filters := catalog.Filters{Facets: facets}
	if err := parsePageAndPrices(values, maxPageSize, &filters); err != nil {
		return catalog.Filters{}, err
	}
	if filters.RandomSeed, err = parseOptionalInt64(values, "random_seed"); err != nil {
		return catalog.Filters{}, err
	}
	if filters.Query, err = validateSearchQuery(values.Get("q")); err != nil {
		return catalog.Filters{}, err
	}
	if filters.ProductCodes, err = parseProductCodes(values.Get("product_codes")); err != nil {
		return catalog.Filters{}, err
	}
	if filters.Sort, err = parseOptionalEnum(values, "sort"); err != nil {
		return catalog.Filters{}, err
	}
	view, err := parseOptionalEnum(values, "view")
	if err != nil {
		return catalog.Filters{}, err
	}
	filters.Cards = view == "cards"
	count, err := parseOptionalEnum(values, "count")
	if err != nil {
		return catalog.Filters{}, err
	}
	filters.OmitTotal = count == "none"
	return filters, nil
}

func parsePageAndPrices(values url.Values, maxPageSize int, filters *catalog.Filters) error {
	var err error
	if filters.Limit, err = parseBoundedInt(values, "limit", 20, maxPageSize); err != nil {
		return err
	}
	if filters.Offset, err = parseOffset(values); err != nil {
		return err
	}
	if filters.MinPrice, err = parsePrice(values, "min_price"); err != nil {
		return err
	}
	if filters.MaxPrice, err = parsePrice(values, "max_price"); err != nil {
		return err
	}
	if filters.MinPrice != nil && filters.MaxPrice != nil && *filters.MinPrice > *filters.MaxPrice {
		return fmt.Errorf("min_price must not exceed max_price")
	}
	return nil
}

func parsePriceRangeFilters(values url.Values) (catalog.Facets, error) {
	facets, err := parseFacets(values)
	if err != nil {
		return catalog.Facets{}, err
	}
	if facets.ProductCodes, err = parseProductCodes(values.Get("product_codes")); err != nil {
		return catalog.Facets{}, err
	}
	return facets, nil
}

func parseProductCodes(raw string) ([]string, error) {
	if strings.TrimSpace(raw) == "" {
		return nil, nil
	}
	seen := make(map[string]struct{})
	result := make([]string, 0)
	for _, candidate := range strings.Split(raw, ",") {
		code := strings.TrimSpace(candidate)
		if code == "" {
			continue
		}
		if utf8.RuneCountInString(code) > maxProductCodeSize {
			return nil, fmt.Errorf("product code must not exceed %d characters", maxProductCodeSize)
		}
		if _, exists := seen[code]; !exists {
			seen[code] = struct{}{}
			result = append(result, code)
		}
		if len(result) > maxProductCodes {
			return nil, fmt.Errorf("product_codes must not contain more than %d values", maxProductCodes)
		}
	}
	return result, nil
}

func parseFacets(values url.Values) (catalog.Facets, error) {
	var facets catalog.Facets
	var err error
	if facets.Availability, err = parseOptionalEnum(values, "availability"); err != nil {
		return catalog.Facets{}, err
	}
	if facets.Categories, err = parseEnumList(values, "categories"); err != nil {
		return catalog.Facets{}, err
	}
	if facets.PlayerRanges, err = parseEnumList(values, "players"); err != nil {
		return catalog.Facets{}, err
	}
	if facets.PlaytimeRanges, err = parseEnumList(values, "playtime"); err != nil {
		return catalog.Facets{}, err
	}
	if facets.AgeRatings, err = parseAgeRatings(values); err != nil {
		return catalog.Facets{}, err
	}
	facets.PriceMovement, err = parseOptionalEnum(values, "price_movement")
	return facets, err
}

func parseBoundedInt(values url.Values, key string, fallback int, maximum int) (int, error) {
	raw := strings.TrimSpace(values.Get(key))
	if raw == "" {
		return min(fallback, maximum), nil
	}
	parsed, err := strconv.Atoi(raw)
	if err != nil || parsed < 1 {
		return 0, fmt.Errorf("%s must be a positive integer", key)
	}
	return min(parsed, maximum), nil
}

func parseOffset(values url.Values) (int, error) {
	raw := strings.TrimSpace(values.Get("offset"))
	if raw == "" {
		return 0, nil
	}
	offset, err := strconv.Atoi(raw)
	if err != nil || offset < 0 || offset > maxCatalogOffset {
		return 0, fmt.Errorf("offset must be between 0 and %d", maxCatalogOffset)
	}
	return offset, nil
}

func parsePrice(values url.Values, key string) (*float64, error) {
	raw := strings.TrimSpace(values.Get(key))
	if raw == "" {
		return nil, nil
	}
	price, err := strconv.ParseFloat(raw, 64)
	if err != nil || math.IsNaN(price) || math.IsInf(price, 0) || price < 0 {
		return nil, fmt.Errorf("%s must be a finite non-negative number", key)
	}
	return &price, nil
}

func parseOptionalInt64(values url.Values, key string) (*int64, error) {
	raw := strings.TrimSpace(values.Get(key))
	if raw == "" {
		return nil, nil
	}
	parsed, err := strconv.ParseInt(raw, 10, 64)
	if err != nil {
		return nil, fmt.Errorf("%s must be an integer", key)
	}
	return &parsed, nil
}

func parseOptionalEnum(params url.Values, key string) (string, error) {
	raw := params.Get(key)
	normalized := strings.ToLower(strings.TrimSpace(raw))
	if normalized == "" {
		return "", nil
	}
	if !slices.Contains(allowedValues[key], normalized) {
		return "", fmt.Errorf("unsupported %s value %q", key, raw)
	}
	return normalized, nil
}

func parseEnumList(params url.Values, key string) ([]string, error) {
	values := parseList(params.Get(key))
	for _, value := range values {
		if !slices.Contains(allowedValues[key], value) {
			return nil, fmt.Errorf("unsupported %s value %q", key, value)
		}
	}
	return values, nil
}

func parseList(raw string) []string {
	seen := make(map[string]struct{})
	result := make([]string, 0)
	for _, part := range strings.Split(strings.ToLower(raw), ",") {
		value := strings.TrimSpace(part)
		if value == "" {
			continue
		}
		if _, exists := seen[value]; !exists {
			seen[value] = struct{}{}
			result = append(result, value)
		}
	}
	return result
}

func parseAgeRatings(params url.Values) ([]int, error) {
	values, err := parseEnumList(params, "age")
	if err != nil {
		return nil, err
	}
	ages := make([]int, 0, len(values))
	for _, value := range values {
		age, _ := strconv.Atoi(value)
		ages = append(ages, age)
	}
	return ages, nil
}

func parseProductHistoryPoints(values url.Values) (int, error) {
	raw := strings.TrimSpace(values.Get("history_points"))
	if raw == "" || raw == "0" {
		return 0, nil
	}
	return parseBoundedInt(values, "history_points", 0, maxHistoryPoints)
}

func validateSearchQuery(raw string) (string, error) {
	query := strings.TrimSpace(raw)
	if utf8.RuneCountInString(query) > maxSearchLength {
		return "", fmt.Errorf("q must not exceed %d characters", maxSearchLength)
	}
	return query, nil
}

func validateProductSlug(raw string) (string, error) {
	slug := strings.ToLower(strings.TrimSpace(raw))
	if slug == "" {
		return "", fmt.Errorf("slug is required")
	}
	if utf8.RuneCountInString(slug) > 200 {
		return "", fmt.Errorf("slug must not exceed 200 characters")
	}
	return slug, nil
}
