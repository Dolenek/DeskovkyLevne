package catalog

import (
	"fmt"
	"strings"
)

const recommendedOrder = "(is_available and latest_price is not null) desc nulls last, latest_price is null, seller_count desc nulls last, "

// A legacy relation cannot identify the selected seller. Fail closed.
func listings(relation string) string {
	if relation != defaultSummaryRelation && relation != "catalog_slug_state" {
		return relation + " listing cross join (select null::numeric as drop_ratio, null::jsonb as discount) drops"
	}
	return relation + ` listing left join public.catalog_price_drops drops
 on drops.drop_slug = listing.product_name_normalized and drops.drop_shop = listing.offer_seller
 and drops.drop_checked = listing.latest_scraped_at and drops.drop_amount = listing.latest_price
 and drops.drop_currency = listing.currency_code and listing.is_available`
}

// The first day the slug was observed is independent of changes of seller.
const firstObservationOrder = `(select history.price_date from public.catalog_daily_price_history history
 where history.canonical_product_id = listing.product_name_normalized
 order by history.price_date limit 1) desc nulls last, `

// Require an actual higher price on another day and a recorded current low.
// Comparisons never cross edition, seller or currency boundaries.
const lowPriceCondition = `exists (
 select 1 from public.catalog_daily_price_history history
 where history.canonical_product_id = listing.product_name_normalized
   and history.seller = listing.offer_seller
   and history.currency_code = listing.currency_code
   and history.price_date between current_date - 29 and current_date
 having min(history.min_price) = listing.latest_price
    and count(distinct history.price_date) >= 2
    and max(history.closing_price) > listing.latest_price
    and (array_agg(history.closing_price order by history.price_date desc))[1] = listing.latest_price
)`

func (r *Repository) catalogWhere(filters Filters) (string, []any) {
	where, args := buildWhere(filters)
	if filters.PriceMovement == "low_30d" && r.summaryRelation != defaultSummaryRelation && r.summaryRelation != "catalog_slug_state" {
		return strings.Replace(where, lowPriceCondition, "false", 1), args
	}
	return where, args
}

func catalogProjection(cards bool, offerSeller string) string {
	if !cards {
		return fmt.Sprintf(catalogRowsSelect, offerSeller)
	}
	// Keep the scanner shape but omit description, search index and chart payloads.
	return `select product_code, product_name, product_name_normalized, null::text,
 currency_code, availability_label, stock_status_label, latest_price::double precision,
 previous_price::double precision, null::double precision, list_price_with_vat::double precision,
 null::text, latest_scraped_at::text, hero_image_url, coalesce(gallery_image_urls[1:1], '{}'::text[]),
 null::text, coalesce(supplementary_parameters, '[]'::jsonb),
 jsonb_strip_nulls(jsonb_build_object('gameLanguage',metadata->>'gameLanguage',
 'minPlayers',min_players,'maxPlayers',max_players,'minPlaytime',min_playtime_minutes,
 'maxPlaytime',max_playtime_minutes,'minAge',min_age)),
 ` + offerSeller + ` as offer_seller, '[]'::jsonb, coalesce(category_tags, '{}'::text[]),
 coalesce(seller_count,1), drops.discount, count(*) over()::bigint from `
}

func titleRank(relation string, position int) string {
	return fmt.Sprintf(`case when %[1]s = $%[2]d or product_name_normalized = replace($%[2]d,' ','-') then 0
 when starts_with(%[1]s, $%[2]d) then 1 else 2 end, `, normalizedTitle(relation), position)
}
