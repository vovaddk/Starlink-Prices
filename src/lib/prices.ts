/** Display currencies offered in the currency switcher. */
export const DISPLAY_CURRENCIES = [
  'EUR',
  'USD',
  'GBP',
  'UAH',
  'PLN',
  'CZK',
  'SEK',
  'DKK',
  'NOK',
  'CHF',
] as const;
export type DisplayCurrency = (typeof DISPLAY_CURRENCIES)[number];

/** European markets (ISO 3166-1 alpha-2) plus Ukraine. */
// prettier-ignore
export const EUROPE_CODES = new Set([
  'AL', 'AD', 'AT', 'BA', 'BE', 'BG', 'CH', 'CY', 'CZ', 'DE', 'DK', 'EE', 'ES', 'FI', 'FO', 'FR',
  'GB', 'GI', 'GR', 'HR', 'HU', 'IE', 'IS', 'IT', 'LI', 'LT', 'LU', 'LV', 'MC', 'MD', 'ME', 'MK',
  'MT', 'NL', 'NO', 'PL', 'PT', 'RO', 'RS', 'SE', 'SI', 'SJ', 'SK', 'SM', 'UA', 'VA', 'XK',
]);

export type Rates = Record<string, number>;

export interface RawKit {
  description?: string;
  price?: number | null;
}
export interface RawCountry {
  regionCode: string;
  currencyCode: string;
  kits?: RawKit[];
}
export interface RawBlock {
  invitationType?: string;
  countries?: RawCountry[];
}

/** Kit prices for one country, in the country's own currency. */
export interface CountryKits {
  code: string;
  currency: string;
  mini: number | null;
  standard: number | null;
}

/** Table row: prices already converted to EUR. */
export interface PriceRow {
  code: string;
  name: string;
  mini: number | null;
  standard: number | null;
}

const isBuyableKit = (kit: RawKit): kit is RawKit & { price: number } =>
  typeof kit.price === 'number' &&
  kit.price > 0 &&
  // 12-month kits are bundled with a subscription commitment, not the one-off kit price.
  !/12-month/i.test(kit.description ?? '');

/**
 * Picks the Mini and Standard kit price for every European market in the
 * pricing dataset. The first block that lists a country wins (the consumer
 * offer comes first in the dataset).
 */
export function extractKits(blocks: RawBlock[]): CountryKits[] {
  const byCode = new Map<string, CountryKits>();
  for (const block of blocks) {
    for (const country of block.countries ?? []) {
      const code = country.regionCode;
      if (!EUROPE_CODES.has(code) || byCode.has(code)) continue;
      let mini: number | null = null;
      let standard: number | null = null;
      for (const kit of (country.kits ?? []).filter(isBuyableKit)) {
        const desc = (kit.description ?? '').toLowerCase();
        if (desc.includes('mini')) mini ??= kit.price;
        else if (desc.includes('standard')) standard ??= kit.price;
      }
      byCode.set(code, { code, currency: country.currencyCode, mini, standard });
    }
  }
  return [...byCode.values()];
}

/** Converts an amount between two currencies using EUR-based rates. */
export function convert(amount: number, from: string, to: string, rates: Rates): number {
  const fromRate = rates[from];
  const toRate = rates[to];
  if (!fromRate || !toRate) throw new Error(`Missing exchange rate for ${!fromRate ? from : to}`);
  return (amount / fromRate) * toRate;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

const regionNames = new Intl.DisplayNames(['en'], { type: 'region' });

/** Builds EUR table rows, sorted by country name. */
export function toRows(kits: CountryKits[], rates: Rates): PriceRow[] {
  const toEur = (price: number | null, currency: string) =>
    price === null ? null : round2(convert(price, currency, 'EUR', rates));
  return kits
    .map((k) => ({
      code: k.code,
      name: regionNames.of(k.code) ?? k.code,
      mini: toEur(k.mini, k.currency),
      standard: toEur(k.standard, k.currency),
    }))
    .sort((a, b) => a.name.localeCompare(b.name, 'en'));
}

export type SortKey = 'name' | 'mini' | 'standard';
export type SortDir = 'asc' | 'desc';

/** Sorts rows without mutating the input. Missing prices always go last. */
export function sortRows<T extends PriceRow>(rows: readonly T[], key: SortKey, dir: SortDir): T[] {
  const sign = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    if (key === 'name') return sign * a.name.localeCompare(b.name, 'en');
    const x = a[key];
    const y = b[key];
    if (x === null || y === null) {
      if (x === y) return a.name.localeCompare(b.name, 'en');
      return x === null ? 1 : -1;
    }
    return sign * (x - y) || a.name.localeCompare(b.name, 'en');
  });
}

/** Case- and accent-insensitive country name match. */
export function matchesQuery(name: string, query: string): boolean {
  const norm = (s: string) =>
    s
      .normalize('NFD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .trim();
  return norm(name).includes(norm(query));
}

const formatters = new Map<string, Intl.NumberFormat>();

/** Formats a EUR amount in the chosen currency, e.g. "€225" or "PLN 975". */
export function formatPrice(eur: number, currency: string, rates: Rates): string {
  let fmt = formatters.get(currency);
  if (!fmt) {
    fmt = new Intl.NumberFormat('en-GB', {
      style: 'currency',
      currency,
      currencyDisplay: 'narrowSymbol',
      maximumFractionDigits: 0,
    });
    formatters.set(currency, fmt);
  }
  return fmt.format(convert(eur, 'EUR', currency, rates));
}
