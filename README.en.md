<h1 align="center">Deskovky Levně</h1>

<p align="center">
  <strong>Board game price comparison across Czech retailers</strong><br>
  Pick a language edition, compare offers and see when each shop had its best price.
</p>

<p align="center">
  <a href="https://www.deskovkylevne.com/"><strong>Live site ↗</strong></a> ·
  <a href="https://www.deskovkylevne.com/deskove-hry/etherfields">Etherfields price history</a> ·
  <a href="docs/architecture/overview.md">Architecture</a> ·
  <a href="README.md">Česky</a>
</p>

[![Desktop storefront with live catalog counts and 30-day lows, alongside the mobile offer comparison for Dixit](public/assets/readme-home.PNG)](https://www.deskovkylevne.com/)

<p align="center">
  <strong>React 19 · TypeScript · Go · PostgreSQL · Redis</strong>
</p>

## Keeping 8.27 million price checks

If a shop returns the same offer thirty times, all thirty checks matter. They distinguish a stable
price from a gap in monitoring. The description, image gallery and specifications only need two
full copies, one at the start of the run and one at the end.

![PostgreSQL storage for the same checks. Original model 43.00 GB, compact model 12.83 GB, a difference of 30.17 GB or 70.2%.](public/assets/readme-storage-en.svg)

A comparison on production data from 12 December 2026 reduced the number of full records
from **8,267,256 to 1,393,602**. Each check kept its timestamp, price, currency and availability.
A new image or description starts a new run even if the price stays the same.

<details>
<summary><strong>Measurement and verification</strong></summary>

| PostgreSQL allocation at the same cutoff | Original | Compact |
| --- | ---: | ---: |
| History and supporting tables | 39.62 GB | 7.78 GB |
| Retained daily aggregates | 2.74 GB | 2.74 GB |
| Recomputed daily prices | — | 1.99 GB |
| Catalog and seller projections | 0.64 GB | 0.32 GB |
| **Total** | **43.00 GB** | **12.83 GB** |

Measurements include indexes and TOAST. One GB is one billion bytes.
Both layouts coexisted during verification, so the 30.17 GB difference measures
the storage each layout requires. It does not represent disk space reclaimed.

An independent aggregation reproduced **5,131,797 daily price points** across sellers.
Dates, currencies and closing prices matched. A separate check compared every field of the
first and last full records against the originals.

[Ingestion SQL](infra/db/history/03-ingest.sql) ·
[Record verification](infra/db/history/verify-boundaries.sql) ·
[Storage measurement](infra/db/history/measure.sql) ·
[History design](docs/operations/offer-history.md)

</details>

## Who cut the price of Etherfields?

On 20 November, Svět her cut the price of [Etherfields](https://www.deskovkylevne.com/deskove-hry/etherfields)
from 2,839 to **2,591 Kč**. On 9 December, Xzone dropped its price from 2,749 to **2,699 Kč**.
A chart showing only the cheapest offer across all shops would miss the December price cut entirely.

[![Etherfields price history from 12 November to 13 December 2026. Svět her cut its price by 248 Kč and Xzone by 50 Kč.](public/assets/readme-history.png)](https://www.deskovkylevne.com/deskove-hry/etherfields)

The [30-day low filter](https://www.deskovkylevne.com/deskove-hry?availability=available&price_movement=low_30d)
compares the same edition, shop and currency. It requires at least two observed days and a higher
closing price on one of them. The current price must match both the latest closing price and
the lowest price recorded at any point in the window.

[SQL predicate](apps/api-go/internal/catalog/collections.go) ·
[TypeScript chart model](src/components/product-chart/chartData.ts)

## Did the price actually drop?

A game listed at CZK 349 against a suggested price of CZK 1,699 looks like
a bargain. If the same shop sold it for CZK 199 yesterday, the price went up.

For the [biggest price drops](https://www.deskovkylevne.com/deskove-hry?availability=available&price_movement=decreased&sort=discount),
PostgreSQL requires evidence of the previous selling price on two distinct
days for the same offer, edition and currency. Each drop has its own expiry,
so a stalled scraper cannot keep an old deal on the homepage indefinitely.

[Eligibility and expiry](infra/db/history/quality/discounts.sql) ·
[Price review](infra/db/history/quality/quarantine.sql) ·
[Boundary tests](tests/sql/price-drops.sql)

## Three engineering decisions

PostgreSQL builds [daily history and catalog projections](docs/operations/data-refresh.md) after ingestion.
The Go API reads those projections. React uses one public URL per edition and draws a separate
price series for each seller.

| Problem | Implementation |
| --- | --- |
| **One title, multiple editions** | Three Catan offers from one shop each held a constant price. Grouping them together produced different daily lows and highs on 290 days. [Language-aware matching](docs/domain/product-model.md#language-editions) keeps Czech and English copies separate. |
| **Several visitors request the same data** | When Redis misses, Go shares one load per key through [`singleflight`](apps/api-go/internal/http/service_cache.go). If the first visitor leaves, the load continues for the remaining callers. [Cancellation test](apps/api-go/internal/http/service_cache_test.go) |
| **Another commit lands during a build** | The [deployment agent](infra/production/deploy.py) checks `main` and the CI result for the exact SHA again before activation. Failed activation checks restore the previous frontend and API. [Rollback tests](infra/production/test_deployment.py) |

## Run locally

Use Node.js 24 with npm, Go 1.26.8+ and PostgreSQL with the [catalog read models](docs/operations/data-refresh.md).
Copy the [example configuration](apps/api-go/.env.example) to `apps/api-go/.env` and set `DATABASE_URL`.
Redis is optional.

```bash
npm ci
npm run dev
```

The development command starts Vite and the Go API together. Use `npm run dev:frontend` or `npm run api:dev` to run either one separately.

<details>
<summary><strong>Tests and build</strong></summary>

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

[GitHub Actions](.github/workflows/ci.yml) also checks the Docker image, nginx configuration
and deployment rollback. The [build guide](docs/operations/build-and-deploy.md) covers
Linux dependencies and static product previews for search engines.

</details>

[Documentation](docs/README.md) · [HTTP API](docs/api/http-api.md) · [Frontend](docs/frontend/runtime.md) · [Configuration](docs/operations/configuration.md) · [Deployment](docs/operations/continuous-deployment.md)
