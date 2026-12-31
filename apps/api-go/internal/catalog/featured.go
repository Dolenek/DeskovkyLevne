package catalog

import (
	"context"
	"encoding/json"
	"fmt"
)

// FeaturedRow carries only card presentation, pricing and the canonical link.
type FeaturedRow struct {
	Discount      json.RawMessage `json:"discount"`
	Slug          string          `json:"product_name_normalized"`
	ProductName   *string         `json:"product_name"`
	Currency      *string         `json:"currency_code"`
	Availability  *string         `json:"availability_label"`
	LatestPrice   float64         `json:"latest_price"`
	PreviousPrice *float64        `json:"previous_price"`
	ListPrice     *float64        `json:"list_price_with_vat"`
	HeroImage     *string         `json:"hero_image_url"`
	CategoryTags  []string        `json:"category_tags"`
	SellerCount   int             `json:"seller_count"`
}

func buildFeaturedQuery(relation string, productCodes []string, limit int) (string, []any) {
	where, args := buildWhere(relation, Filters{Facets: Facets{Availability: "available", ProductCodes: productCodes}})
	eligible := where + " and latest_price is not null"
	poolLimit := fmt.Sprintf(" limit $%d", len(args)+1)
	args = append(args, limit)
	products := `select product_name_normalized, product_name, currency_code, availability_label,
   latest_price::double precision, previous_price::double precision,
   list_price_with_vat::double precision, hero_image_url,
   coalesce(category_tags[1:1], '{}'::text[]), coalesce(seller_count, 1), drops.discount
 from ` + listings(relation)
	if !isCatalogState(relation) {
		return products + eligible + " order by random()" + poolLimit, args
	}

	// One row per canonical slug lets us draw the pool before reading card
	// fields or matching the selected offer against its discount evidence.
	query := `with pool as (
 select product_name_normalized as pool_slug, random() as draw
 from ` + relation + eligible + " order by draw" + poolLimit + `
)
` + products + `
 join pool on pool.pool_slug = listing.product_name_normalized
 order by pool.draw`
	return query, args
}

func (r *Repository) FetchFeatured(ctx context.Context, productCodes []string, limit int) ([]FeaturedRow, error) {
	query, args := buildFeaturedQuery(r.summaryRelation, productCodes, limit)
	rows, err := r.db.Query(ctx, query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	products := make([]FeaturedRow, 0, limit)
	for rows.Next() {
		var product FeaturedRow
		if err := rows.Scan(&product.Slug, &product.ProductName, &product.Currency, &product.Availability,
			&product.LatestPrice, &product.PreviousPrice, &product.ListPrice, &product.HeroImage,
			&product.CategoryTags, &product.SellerCount, &product.Discount); err != nil {
			return nil, err
		}
		products = append(products, product)
	}
	return products, rows.Err()
}
