package config

import (
	"net/netip"
	"testing"
	"time"
)

func TestLoadUsesSecurityDefaults(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/example")
	t.Setenv("API_TRUSTED_PROXY_CIDRS", "")

	cfg, err := Load()
	if err != nil {
		t.Fatalf("load config: %v", err)
	}
	if cfg.Pool.DatabaseRole != "tlamasite_api" {
		t.Fatalf("unexpected database role %q", cfg.Pool.DatabaseRole)
	}
	if cfg.ReadHeaderTimeout != 5*time.Second || cfg.MaxHeaderBytes != 32*1024 {
		t.Fatalf("unexpected HTTP security defaults: %#v", cfg)
	}
}

func TestLoadClampsOperationalBounds(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/tlamasite")
	t.Setenv("API_TRUSTED_PROXY_CIDRS", "")
	t.Setenv("API_MAX_PAGE_SIZE", "1")
	t.Setenv("API_MAX_HEADER_BYTES", "1024")
	t.Setenv("API_DB_MAX_CONNS", "0")
	t.Setenv("API_DB_MIN_CONNS", "9")
	t.Setenv("API_CATALOG_SUMMARY_RELATION", " ")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.MaxPageSize != 10 || cfg.MaxHeaderBytes != 8*1024 {
		t.Fatalf("unexpected HTTP bounds: %#v", cfg)
	}
	if cfg.Pool.MaxConns != 1 || cfg.Pool.MinConns != 1 {
		t.Fatalf("unexpected database bounds: %#v", cfg.Pool)
	}
	if cfg.CatalogSummaryRelation != "public.catalog_slug_state" {
		t.Fatalf("unexpected summary relation %q", cfg.CatalogSummaryRelation)
	}
}

func TestLoadRequiresDatabaseURL(t *testing.T) {
	t.Setenv("DATABASE_URL", " ")
	t.Setenv("API_TRUSTED_PROXY_CIDRS", "")
	if _, err := Load(); err == nil || err.Error() != "DATABASE_URL is required" {
		t.Fatalf("unexpected missing database URL error: %v", err)
	}
}

func TestInvalidEnvironmentValuesUseConfiguredFallbacks(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/example")
	t.Setenv("API_TRUSTED_PROXY_CIDRS", "")
	t.Setenv("API_MAX_PAGE_SIZE", "not-an-integer")
	t.Setenv("API_DB_MAX_CONNS", "999999999999")
	t.Setenv("API_READ_HEADER_TIMEOUT", "tomorrow")
	t.Setenv("API_DB_SIMPLE_PROTOCOL", "sometimes")

	cfg, err := Load()
	if err != nil {
		t.Fatal(err)
	}
	if cfg.MaxPageSize != 200 || cfg.Pool.MaxConns != 30 ||
		cfg.ReadHeaderTimeout != 5*time.Second || !cfg.Pool.SimpleProtocol {
		t.Fatalf("unexpected fallback values: %#v", cfg)
	}
}

func TestCacheDefaultsAndRouteTimeouts(t *testing.T) {
	t.Setenv("API_CACHE_NAMESPACE", " ")
	t.Setenv("API_CACHE_TTL_CATALOG", "0")
	t.Setenv("API_CACHE_TTL_SEARCH", "bad")
	t.Setenv("API_CACHE_TTL_PRODUCT", "-1s")
	t.Setenv("API_CACHE_TTL_DISCOUNTS", " 800ms ")
	t.Setenv("API_CACHE_TTL_PRICE_RANGE", "")
	t.Setenv("API_TIMEOUT_CATALOG", "0")
	t.Setenv("API_TIMEOUT_PRODUCT", "-1s")

	want := CacheOptions{
		Namespace:  "api-v5",
		CatalogTTL: 120 * time.Second, SearchTTL: time.Minute, ProductTTL: 300 * time.Second,
		DiscountsTTL: 800 * time.Millisecond, PriceRangeTTL: 180 * time.Second,
	}
	if got := readCache(); got != want {
		t.Fatalf("unexpected cache options: %#v", got)
	}
	if got := readTimeouts(); got.Catalog != 0 || got.Product != -time.Second {
		t.Fatalf("nonpositive route timeouts must disable middleware: %#v", got)
	}
}

func TestReadCIDRsMasksPrefixesAndTrimsWhitespace(t *testing.T) {
	t.Setenv("TEST_CIDRS", " 10.20.30.40/24, 2001:db8::5/64 ")
	prefixes, err := readCIDRs("TEST_CIDRS")
	if err != nil {
		t.Fatalf("read CIDRs: %v", err)
	}
	want := []netip.Prefix{
		netip.MustParsePrefix("10.20.30.0/24"),
		netip.MustParsePrefix("2001:db8::/64"),
	}
	if len(prefixes) != len(want) || prefixes[0] != want[0] || prefixes[1] != want[1] {
		t.Fatalf("unexpected CIDRs: %#v", prefixes)
	}
}

func TestLoadRejectsInvalidTrustedProxyCIDR(t *testing.T) {
	t.Setenv("DATABASE_URL", "postgres://localhost/example")
	t.Setenv("API_TRUSTED_PROXY_CIDRS", "not-a-cidr")

	if _, err := Load(); err == nil {
		t.Fatal("expected invalid trusted proxy CIDR to fail")
	}
}
