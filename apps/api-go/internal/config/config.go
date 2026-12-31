package config

import (
	"cmp"
	"errors"
	"fmt"
	"net/netip"
	"os"
	"strconv"
	"strings"
	"time"
)

type Config struct {
	ServerAddress          string
	DatabaseURL            string
	CatalogSummaryRelation string
	ReadTimeout            time.Duration
	ReadHeaderTimeout      time.Duration
	WriteTimeout           time.Duration
	IdleTimeout            time.Duration
	MaxHeaderBytes         int
	MaxPageSize            int
	RedisAddr              string
	RedisPassword          string
	RedisDB                int
	Pool                   PoolOptions
	Router                 RouterOptions
	Cache                  CacheOptions
}

type PoolOptions struct {
	DatabaseRole    string
	MaxConns        int32
	MinConns        int32
	MaxConnIdleTime time.Duration
	MaxConnLifetime time.Duration
	SimpleProtocol  bool
}

type RouterOptions struct {
	AllowedOrigin     string
	TrustedProxyCIDRs []netip.Prefix
	Timeouts          RouteTimeouts
}

type RouteTimeouts struct {
	Health     time.Duration
	Ready      time.Duration
	Catalog    time.Duration
	Search     time.Duration
	Product    time.Duration
	Discounts  time.Duration
	Metadata   time.Duration
	PriceRange time.Duration
}

type CacheOptions struct {
	Namespace     string
	CatalogTTL    time.Duration
	SearchTTL     time.Duration
	ProductTTL    time.Duration
	DiscountsTTL  time.Duration
	PriceRangeTTL time.Duration
}

func Load() (Config, error) {
	proxies, err := readCIDRs("API_TRUSTED_PROXY_CIDRS")
	if err != nil {
		return Config{}, err
	}
	databaseURL := strings.TrimSpace(os.Getenv("DATABASE_URL"))
	if databaseURL == "" {
		return Config{}, errors.New("DATABASE_URL is required")
	}
	return Config{
		DatabaseURL:            databaseURL,
		ServerAddress:          getenv("API_ADDRESS", ":8080"),
		CatalogSummaryRelation: getenv("API_CATALOG_SUMMARY_RELATION", "public.catalog_slug_state"),
		ReadTimeout:            readDuration("API_READ_TIMEOUT", 10*time.Second),
		ReadHeaderTimeout:      readDuration("API_READ_HEADER_TIMEOUT", 5*time.Second),
		WriteTimeout:           readDuration("API_WRITE_TIMEOUT", 15*time.Second),
		IdleTimeout:            readDuration("API_IDLE_TIMEOUT", 60*time.Second),
		MaxHeaderBytes:         max(8*1024, readValue("API_MAX_HEADER_BYTES", 32*1024, strconv.Atoi)),
		MaxPageSize:            max(10, readValue("API_MAX_PAGE_SIZE", 200, strconv.Atoi)),
		RedisAddr:              strings.TrimSpace(os.Getenv("REDIS_ADDR")),
		RedisPassword:          os.Getenv("REDIS_PASSWORD"),
		RedisDB:                readValue("REDIS_DB", 0, strconv.Atoi),
		Pool:                   readPool(),
		Router: RouterOptions{
			AllowedOrigin:     getenv("FRONTEND_ORIGIN", "http://localhost:5173"),
			TrustedProxyCIDRs: proxies,
			Timeouts:          readTimeouts(),
		},
		Cache: readCache(),
	}, nil
}

func readPool() PoolOptions {
	maxConns := max(1, readInt32("API_DB_MAX_CONNS", 30))
	return PoolOptions{
		DatabaseRole:    getenv("API_DATABASE_ROLE", "tlamasite_api"),
		MaxConns:        maxConns,
		MinConns:        min(maxConns, max(0, readInt32("API_DB_MIN_CONNS", 5))),
		MaxConnIdleTime: readDuration("API_DB_MAX_CONN_IDLE", 5*time.Minute),
		MaxConnLifetime: readDuration("API_DB_MAX_CONN_LIFETIME", 2*time.Hour),
		SimpleProtocol:  readValue("API_DB_SIMPLE_PROTOCOL", true, strconv.ParseBool),
	}
}

func readTimeouts() RouteTimeouts {
	return RouteTimeouts{
		Health:     readDuration("API_TIMEOUT_HEALTH", 2*time.Second),
		Ready:      readDuration("API_TIMEOUT_READY", 2*time.Second),
		Catalog:    readDuration("API_TIMEOUT_CATALOG", 6*time.Second),
		Search:     readDuration("API_TIMEOUT_SEARCH", 3*time.Second),
		Product:    readDuration("API_TIMEOUT_PRODUCT", 6*time.Second),
		Discounts:  readDuration("API_TIMEOUT_DISCOUNTS", 4*time.Second),
		Metadata:   readDuration("API_TIMEOUT_METADATA", 4*time.Second),
		PriceRange: readDuration("API_TIMEOUT_PRICE_RANGE", 4*time.Second),
	}
}

func readCache() CacheOptions {
	return CacheOptions{
		Namespace:     getenv("API_CACHE_NAMESPACE", "api-v5"),
		CatalogTTL:    readTTL("API_CACHE_TTL_CATALOG", 120*time.Second),
		SearchTTL:     readTTL("API_CACHE_TTL_SEARCH", 60*time.Second),
		ProductTTL:    readTTL("API_CACHE_TTL_PRODUCT", 300*time.Second),
		DiscountsTTL:  readTTL("API_CACHE_TTL_DISCOUNTS", 60*time.Second),
		PriceRangeTTL: readTTL("API_CACHE_TTL_PRICE_RANGE", 180*time.Second),
	}
}

func readTTL(key string, fallback time.Duration) time.Duration {
	if ttl := readDuration(key, fallback); ttl > 0 {
		return ttl
	}
	return fallback
}

func readDuration(key string, fallback time.Duration) time.Duration {
	return readValue(key, fallback, time.ParseDuration)
}

func readValue[T any](key string, fallback T, parse func(string) (T, error)) T {
	value, err := parse(strings.TrimSpace(os.Getenv(key)))
	if err != nil {
		return fallback
	}
	return value
}

func readInt32(key string, fallback int32) int32 {
	value, err := strconv.ParseInt(strings.TrimSpace(os.Getenv(key)), 10, 32)
	if err != nil {
		return fallback
	}
	return int32(value)
}

func getenv(key, fallback string) string {
	return cmp.Or(strings.TrimSpace(os.Getenv(key)), fallback)
}

func readCIDRs(key string) ([]netip.Prefix, error) {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return nil, nil
	}
	prefixes := make([]netip.Prefix, 0, 2)
	for _, candidate := range strings.Split(raw, ",") {
		prefix, err := netip.ParsePrefix(strings.TrimSpace(candidate))
		if err != nil {
			return nil, fmt.Errorf("%s contains invalid CIDR %q", key, candidate)
		}
		prefixes = append(prefixes, prefix.Masked())
	}
	return prefixes, nil
}
