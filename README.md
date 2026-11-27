# Starlink Prices

Starlink Mini and Standard kit prices in 37 European markets and Ukraine, side by side, in the currency you choose.

![Desktop preview](docs/preview.png)

<img src="docs/preview-mobile.png" alt="Mobile preview" width="300" />

**Live demo:** https://vovaddk.github.io/Starlink-Prices/

> Practice project — not affiliated with Starlink or SpaceX.

## Stack

- [Astro](https://astro.build/) 7, static output, TypeScript (strict)
- Archivo variable font, self-hosted through Fontsource
- A small vanilla TypeScript island for search, sorting and currency switching
- Vitest for the data logic, Playwright + axe-core for the smoke tests
- ESLint (typescript-eslint, eslint-plugin-astro) and Prettier
- GitHub Actions: CI and a GitHub Pages deploy that also runs every day

## Features

- Price table for every European market in the dataset, with an inline bar per price so outliers stand out
- A dot plot in the header shows how prices spread, with a plain-text summary of the cheapest and most expensive market for each kit
- Search by country name (case- and accent-insensitive) with an empty state
- Sort with the column headers or the "Sort by" select; markets that do not sell a kit always stay at the bottom
- Currency switcher with 10 currencies; the page works in EUR without JavaScript
- Accessible: real `<table>` markup, header buttons with `aria-sort`, labelled controls, a live status line, skip link, visible focus, `prefers-reduced-motion`
- SEO: description, canonical, Open Graph/Twitter image, sitemap, robots.txt, `Dataset` JSON-LD

## How the data works

Everything is fetched at **build time**. The browser never calls an exchange-rate API.

1. `src/data/landing-prices.json` is a saved copy of Starlink’s public pricing data. `extractKits()` in `src/lib/prices.ts` picks the one-off Mini and Standard kit price for each European market, in that market’s currency. It skips zero prices and 12-month subscription bundles.
2. `loadRates()` in `src/lib/rates.ts` reads `EXCHANGE_RATE_API_KEY` from the environment and fetches EUR-based rates from [ExchangeRate-API](https://www.exchangerate-api.com/). If the key is missing or the request fails, it uses the committed snapshot in `src/data/rates.json`, so local and CI builds work without a key.
3. Prices are converted to EUR and rendered into the HTML. Only the 10 display rates are embedded in the page for the currency switcher.
4. `deploy.yml` runs on every push and every day at 04:17 UTC (`schedule:` cron), so the published rates stay current. Both workflows grep `dist/` to make sure no API key ships.

### Setting the key

The only environment variable is `EXCHANGE_RATE_API_KEY` (documented in `.env.example`). It is optional and read only at build time.

Add a repository secret named `EXCHANGE_RATE_API_KEY` (Settings → Secrets and variables → Actions). For a local build with live rates, set it in the shell (the build reads `process.env`, not a `.env` file):

```bash
EXCHANGE_RATE_API_KEY=your-key npm run build
```

To refresh the committed snapshot, replace the numbers in `src/data/rates.json` (same currency list) and update `updatedAt`.

### Security note: rotate the old key

Earlier versions of this repository hard-coded an ExchangeRate-API key in `main.py` and in the page’s JavaScript. The key is gone from the working tree, but **it is still in the git history**, so treat it as public: revoke or rotate it in the ExchangeRate-API dashboard and use a new key only through the `EXCHANGE_RATE_API_KEY` secret.

## Project structure

```text
src/
  components/      Intro (title + dot plot), PriceTable, SiteFooter
  data/            landing-prices.json (pricing dataset), rates.json (rates snapshot)
  layouts/         Base.astro (head, SEO tags, skip link)
  lib/             prices.ts (extract, convert, sort, search, format), rates.ts (build-time loader), dataset.ts
  pages/           index.astro
  scripts/         price-table.ts (client-side search, sort, currency)
  styles/          global.css (design tokens)
tests/             Playwright smoke test
.github/workflows/ ci.yml, deploy.yml
```

## Scripts

| Command           | What it does                                      |
| ----------------- | ------------------------------------------------- |
| `npm run dev`     | Start the dev server                              |
| `npm run build`   | Build the static site into `dist/`                |
| `npm run preview` | Serve the build                                   |
| `npm run check`   | Type-check with `astro check`                     |
| `npm run lint`    | ESLint and Prettier check                         |
| `npm test`        | Vitest unit tests, then the Playwright smoke test |

The Playwright test runs against `npm run preview` on port 5212 and uses the installed Chrome (`channel: 'chrome'`; CI installs it with `npx playwright install --with-deps chrome`). Build first.

## Notes

- Prices are for the hardware kit only, without shipping, checkout taxes or a subscription.
- Country names come from `Intl.DisplayNames`, so there is no hand-written name list to keep in sync.
- The old Python generator (`main.py`) was replaced by the Astro build.
