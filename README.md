<h1 align="center">Deskovky Levně</h1>

<p align="center">
  <strong>Srovnávač cen deskových her v českých e-shopech</strong><br>
  Vyberte si jazykové vydání, porovnejte nabídky a zjistěte, kdy měl který obchod nejlepší cenu.
</p>

<p align="center">
  <a href="https://www.deskovkylevne.com/"><strong>Otevřít web ↗</strong></a> ·
  <a href="https://www.deskovkylevne.com/deskove-hry/etherfields">Historie cen Etherfields</a> ·
  <a href="docs/architecture/overview.md">Architektura</a> ·
  <a href="README.en.md">English</a>
</p>

[![Domovská stránka s počtem her a doplňků, nabídkami na 30denním minimu a mobilním detailem Dixitu](public/assets/readme-home.PNG)](https://www.deskovkylevne.com/)

<p align="center">
  <strong>React 19 · TypeScript · Go · PostgreSQL · Redis</strong>
</p>

## Jak uchovat 8,27 milionu kontrol cen

Když obchod třicetkrát za sebou vrátí stejnou nabídku, má smysl si všech třicet kontrol pamatovat.
Jinak v grafu nelze rozlišit stabilní cenu od výpadku měření. Přitom stačí uložit celý popis,
galerii a parametry hry jen při první a poslední kontrole v této řadě.

![PostgreSQL při stejném počtu kontrol. Původní model 43,00 GB, kompaktní model 12,83 GB. Rozdíl 30,17 GB neboli 70,2 %.](public/assets/readme-storage-cs.svg)

Při porovnání obou modelů na produkčních datech k 12. prosinci 2026 klesl počet úplných záznamů
z **8 267 256 na 1 393 602**. U každé kontroly zůstaly čas, cena, měna a dostupnost.
Změna popisu nebo obrázku zahájí nové období, i když se cena nezmění.

<details>
<summary><strong>Jak se měřila velikost a kontrolovala správnost</strong></summary>

| Velikost dat v PostgreSQL ke stejnému datu | Původní model | Kompaktní model |
| --- | ---: | ---: |
| Historie včetně podpůrných tabulek | 39,62 GB | 7,78 GB |
| Původní denní souhrny | 2,74 GB | 2,74 GB |
| Nově vypočtené denní ceny | — | 1,99 GB |
| Katalog a nabídky obchodů | 0,64 GB | 0,32 GB |
| **Celkem** | **43,00 GB** | **12,83 GB** |

Měření zahrnuje indexy a TOAST. Jeden GB odpovídá miliardě bajtů.
Při ověřování existovaly obě varianty současně. Rozdíl 30,17 GB tedy vyjadřuje
velikost porovnávaných modelů, nikoli místo uvolněné na disku.

Nezávislý přepočet ověřil **5 131 797 denních bodů** po obchodech.
Souhlasily dny, měny i závěrečné ceny. Kontrola úplných záznamů porovnala všechna
pole u první a poslední kopie každého období.

[Zápis pozorování](infra/db/history/03-ingest.sql) ·
[Ověření kopií](infra/db/history/verify-boundaries.sql) ·
[Měření velikosti](infra/db/history/measure.sql) ·
[Ukládání historie](docs/operations/offer-history.md)

</details>

## Kdo zlevnil Etherfields a o kolik?

Svět her 20. listopadu snížil cenu [Etherfields](https://www.deskovkylevne.com/deskove-hry/etherfields)
z 2 839 na **2 591 Kč**. Xzone 9. prosince zlevnil z 2 749 na **2 699 Kč**.
Kdyby graf ukazoval jen nejnižší cenu na trhu, prosincové zlevnění by v něm úplně zmizelo.

[![Měsíční historie cen Etherfields od 12. listopadu do 13. prosince 2026. Svět her zlevnil o 248 Kč a Xzone o 50 Kč.](public/assets/readme-history.png)](https://www.deskovkylevne.com/deskove-hry/etherfields)

Filtr [Nejnižší cena za 30 dní](https://www.deskovkylevne.com/deskove-hry?availability=available&price_movement=low_30d)
porovnává vždy stejné vydání, obchod a měnu. Vyžaduje alespoň dva dny měření a vyšší
závěrečnou cenu v některém z nich. Aktuální cena musí odpovídat poslední závěrečné
ceně i nejnižší hodnotě naměřené během celého období.

[Podmínka v SQL](apps/api-go/internal/catalog/collections.go) ·
[Sestavení grafu v TypeScriptu](src/components/product-chart/chartData.ts)

## Jak poznat, že hra opravdu zlevnila?

Hra za 349 Kč s doporučenou cenou 1 699 Kč vypadá jako skvělá koupě.
Pokud ji ale stejný obchod včera prodával za 199 Kč, právě zdražila.

Pro [nejvíce zlevněné hry](https://www.deskovkylevne.com/deskove-hry?availability=available&price_movement=decreased&sort=discount)
ověřuje PostgreSQL předchozí prodejní cenu ve dvou různých dnech.
Porovnává stejnou nabídku, edici i měnu. Každé zlevnění má vlastní čas
platnosti, takže zmizí i při výpadku sběru dat.

[Výpočet a expirace](infra/db/history/quality/discounts.sql) ·
[Kontrola historie](infra/db/history/quality/quarantine.sql) ·
[Hraniční případy](tests/sql/price-drops.sql)

## Tři rozhodnutí v architektuře

Po importu PostgreSQL [přepočítá denní historii a aktualizuje katalog](docs/operations/data-refresh.md).
Z připravených tabulek čte API v Go. React zobrazí každé vydání na vlastní adrese
a pro každý obchod vykreslí samostatnou cenovou křivku.

| Problém | Řešení v kódu |
| --- | --- |
| **Jeden název, různá vydání** | Jeden obchod vedl Catan pod třemi kódy. Cena u každého zůstávala stejná, ale po sloučení se ve 290 dnech lišilo minimum a maximum. [Rozlišení jazykových vydání](docs/domain/product-model.md#language-editions) odděluje českou a anglickou verzi. |
| **Více lidí čeká na stejný dotaz** | Když v Redis chybí výsledek, Go spojí souběžné požadavky se stejným klíčem přes [`singleflight`](apps/api-go/internal/http/service_cache.go). Pokud první návštěvník zavře stránku, dotaz pro ostatní doběhne. [Test zrušení požadavku](apps/api-go/internal/http/service_cache_test.go) |
| **Během sestavení přibyl další commit** | [Nasazovací služba](infra/production/deploy.py) před aktivací znovu ověří větev `main` a výsledek CI pro konkrétní SHA. Při selhání kontrol po přepnutí obnoví předchozí frontend i API. [Testy nasazení](infra/production/test_deployment.py) |

## Spuštění a testy

Pro vývoj použijte Node.js 24 s npm, Go 1.26.8+ a PostgreSQL s [připravenými tabulkami katalogu](docs/operations/data-refresh.md).
Zkopírujte [vzor konfigurace](apps/api-go/.env.example) do `apps/api-go/.env` a nastavte `DATABASE_URL`.
Redis je volitelný.

```bash
npm ci
npm run dev
```

Jeden příkaz spustí Vite i Go API. Pro samostatný běh slouží `npm run dev:frontend` a `npm run api:dev`.

<details>
<summary><strong>Kontroly před nasazením</strong></summary>

```bash
npx playwright install chromium
npm run lint
npm run check:unused
npm run security:sql
npm test
npm run build
```

```bash
cd apps/api-go
go test -race ./...
go vet ./...
```

[GitHub Actions](.github/workflows/ci.yml) ověřují také obraz Dockeru, nastavení nginx a návrat
na předchozí verzi. [Průvodce sestavením](docs/operations/build-and-deploy.md) popisuje
závislosti pro Linux a generování statických náhledů pro vyhledávače.

</details>

[Dokumentace](docs/README.md) · [HTTP API](docs/api/http-api.md) · [Frontend](docs/frontend/runtime.md) · [Konfigurace](docs/operations/configuration.md) · [Nasazení](docs/operations/continuous-deployment.md)
