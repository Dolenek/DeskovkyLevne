package catalog

import (
	"fmt"
	"strings"
)

type tagFieldMatch struct {
	field string
	tags  []string
}

var categoryTagRules = map[string][]tagFieldMatch{
	"strategicka": {{field: "game_type_tags", tags: []string{"Strategická"}}},
	"rodinna":     {{field: "game_type_tags", tags: []string{"Rodinná"}}},
	"party": {
		{field: "game_type_tags", tags: []string{"Párty", "Party", "Párty hra"}},
		{field: "category_tags", tags: []string{"Párty hry", "Party hry", "Párty", "Párty a zábavné hry"}},
	},
	"detske": {
		{field: "game_type_tags", tags: []string{"Dětská", "Dětské"}},
		{field: "category_tags", tags: []string{"Dětské hry", "Hry pro děti", "Pro děti", "Dětské deskové hry"}},
	},
	"fantasy": {
		{field: "genre_tags", tags: []string{"Fantasy"}},
		{field: "category_tags", tags: []string{"Fantasy"}},
		{field: "game_type_tags", tags: []string{"Fantasy"}},
	},
	"kooperativni": {
		{field: "game_type_tags", tags: []string{"Kooperativní"}},
		{field: "mechanic_tags", tags: []string{"Cooperative Game"}},
	},
	"ekonomicka": {{field: "genre_tags", tags: []string{"Ekonomické"}}},
}

func buildCategoryClause(args *[]any, categories []string) string {
	clauses := make([]string, 0, len(categories))
	for _, category := range categories {
		clean := strings.TrimSpace(category)
		if clean == "" {
			continue
		}
		matches := categoryTagRules[strings.ToLower(clean)]
		if len(matches) == 0 {
			matches = []tagFieldMatch{{field: "category_tags", tags: []string{clean}}}
		}
		fields := make([]string, 0, len(matches))
		for _, match := range matches {
			*args = append(*args, match.tags)
			fields = append(fields, fmt.Sprintf("coalesce(%s, '{}'::text[]) && $%d::text[]", match.field, len(*args)))
		}
		clauses = append(clauses, joinOrClauses(fields))
	}
	return joinOrClauses(clauses)
}

var playerRanges = map[string]string{
	"1-2":    "(min_players <= 2 and coalesce(max_players, min_players) >= 1)",
	"2-4":    "(min_players <= 4 and coalesce(max_players, min_players) >= 2)",
	"4-plus": "(coalesce(max_players, min_players) >= 4)",
}

var playtimeRanges = map[string]string{
	"under-30": "(coalesce(max_playtime_minutes, min_playtime_minutes) <= 30)",
	"30-60":    "(min_playtime_minutes <= 60 and coalesce(max_playtime_minutes, min_playtime_minutes) >= 30)",
	"60-plus":  "(coalesce(max_playtime_minutes, min_playtime_minutes) >= 60)",
}

func buildRangeClause(ranges []string, predicates map[string]string) string {
	clauses := make([]string, 0, len(ranges))
	for _, value := range ranges {
		if predicate := predicates[strings.ToLower(strings.TrimSpace(value))]; predicate != "" {
			clauses = append(clauses, predicate)
		}
	}
	return joinOrClauses(clauses)
}

func buildAgeClause(args *[]any, ages []int) string {
	clauses := make([]string, 0, len(ages))
	for _, age := range ages {
		if age < 1 {
			continue
		}
		*args = append(*args, age)
		clauses = append(clauses, fmt.Sprintf("min_age <= $%d", len(*args)))
	}
	return joinOrClauses(clauses)
}

func joinOrClauses(clauses []string) string {
	if len(clauses) == 0 {
		return ""
	}
	if len(clauses) == 1 {
		return clauses[0]
	}
	return "(" + strings.Join(clauses, " or ") + ")"
}
