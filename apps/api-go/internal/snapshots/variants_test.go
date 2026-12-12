package snapshots

import (
	"encoding/json"
	"testing"
)

func TestLanguageVariants(t *testing.T) {
	detail := ProductDetail{Sellers: []Seller{
		{Metadata: json.RawMessage(`{}`)},
		{Metadata: json.RawMessage(`{"gameLanguage":"en","languageVariants":[{"slug":"catan","language":"cs"},{"slug":"catan-en","language":"en"}]}`)},
	}}
	attachVariants(&detail)
	if detail.Language != "en" || len(detail.Variants) != 2 || detail.Variants[0].Slug != "catan" {
		t.Fatalf("missing language variants: %#v", detail)
	}
}
