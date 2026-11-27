import { describe, expect, it } from 'vitest';
import rates from '../data/rates.json';
import { readDataset } from './dataset';
import {
  convert,
  extractKits,
  formatPrice,
  matchesQuery,
  sortRows,
  toRows,
  type PriceRow,
  type RawBlock,
} from './prices';

const R = { EUR: 1, USD: 1.1, PLN: 4.4, GBP: 0.85 };

describe('convert', () => {
  it('returns the same amount for the same currency', () => {
    expect(convert(225, 'EUR', 'EUR', R)).toBe(225);
  });
  it('converts from EUR and back', () => {
    expect(convert(100, 'EUR', 'USD', R)).toBeCloseTo(110);
    expect(convert(110, 'USD', 'EUR', R)).toBeCloseTo(100);
  });
  it('converts between two non-base currencies through EUR', () => {
    expect(convert(440, 'PLN', 'GBP', R)).toBeCloseTo(85);
  });
  it('throws on an unknown currency instead of returning a wrong price', () => {
    expect(() => convert(1, 'EUR', 'XYZ', R)).toThrow(/XYZ/);
  });
});

describe('formatPrice', () => {
  it('formats a whole-number price in the chosen currency', () => {
    expect(formatPrice(225, 'EUR', R)).toBe('€225');
    expect(formatPrice(100, 'USD', R)).toBe('$110');
  });
});

describe('extractKits', () => {
  const blocks: RawBlock[] = [
    {
      countries: [
        {
          regionCode: 'PL',
          currencyCode: 'PLN',
          kits: [
            { description: 'INTERNET KIT, STARLINK STANDARD', price: 1499 },
            { description: 'Starlink Mini Kit', price: 955 },
            { description: 'Starlink Standard Kit (12-Month)', price: 0 },
          ],
        },
        { regionCode: 'US', currencyCode: 'USD', kits: [{ description: 'Mini', price: 1 }] },
        {
          regionCode: 'CH',
          currencyCode: 'CHF',
          kits: [
            { description: 'INTERNET KIT, STARLINK STANDARD', price: 0 },
            { description: 'Starlink Mini + Gen 3 Router Bundle (12-Month)', price: 231 },
            { description: 'Standard Actuated', price: 329 },
          ],
        },
      ],
    },
    {
      countries: [
        { regionCode: 'PL', currencyCode: 'PLN', kits: [{ description: 'Mini', price: 1 }] },
      ],
    },
  ];

  it('keeps European markets only, first block wins', () => {
    const kits = extractKits(blocks);
    expect(kits.map((k) => k.code)).toEqual(['PL', 'CH']);
    expect(kits[0]).toEqual({ code: 'PL', currency: 'PLN', mini: 955, standard: 1499 });
  });

  it('skips zero prices and 12-month subscription kits', () => {
    expect(extractKits(blocks)[1]).toEqual({
      code: 'CH',
      currency: 'CHF',
      mini: null,
      standard: 329,
    });
  });

  it('reads the real dataset', async () => {
    const kits = extractKits(await readDataset());
    expect(kits.length).toBeGreaterThan(30);
    expect(kits.find((k) => k.code === 'DE')).toEqual({
      code: 'DE',
      currency: 'EUR',
      mini: 225,
      standard: 349,
    });
    for (const k of kits) expect(rates.rates).toHaveProperty(k.currency);
  });
});

describe('toRows', () => {
  it('converts to EUR, names countries in English and sorts by name', () => {
    const rows = toRows(
      [
        { code: 'PL', currency: 'PLN', mini: 440, standard: null },
        { code: 'XK', currency: 'EUR', mini: 299, standard: 349 },
        { code: 'DE', currency: 'EUR', mini: 225, standard: 349 },
      ],
      R,
    );
    expect(rows).toEqual([
      { code: 'DE', name: 'Germany', mini: 225, standard: 349 },
      { code: 'XK', name: 'Kosovo', mini: 299, standard: 349 },
      { code: 'PL', name: 'Poland', mini: 100, standard: null },
    ]);
  });
});

describe('sortRows', () => {
  const rows: PriceRow[] = [
    { code: 'B', name: 'Bravo', mini: 300, standard: null },
    { code: 'A', name: 'Alpha', mini: 200, standard: 400 },
    { code: 'C', name: 'Charlie', mini: null, standard: 350 },
    { code: 'D', name: 'Delta', mini: 200, standard: 500 },
  ];
  const names = (r: PriceRow[]) => r.map((x) => x.name);

  it('sorts by name both ways', () => {
    expect(names(sortRows(rows, 'name', 'asc'))).toEqual(['Alpha', 'Bravo', 'Charlie', 'Delta']);
    expect(names(sortRows(rows, 'name', 'desc'))).toEqual(['Delta', 'Charlie', 'Bravo', 'Alpha']);
  });

  it('sorts by price, breaks ties by name and keeps missing prices last', () => {
    expect(names(sortRows(rows, 'mini', 'asc'))).toEqual(['Alpha', 'Delta', 'Bravo', 'Charlie']);
    expect(names(sortRows(rows, 'mini', 'desc'))).toEqual(['Bravo', 'Alpha', 'Delta', 'Charlie']);
    expect(names(sortRows(rows, 'standard', 'desc'))).toEqual([
      'Delta',
      'Alpha',
      'Charlie',
      'Bravo',
    ]);
  });

  it('does not mutate the input', () => {
    const copy = [...rows];
    sortRows(rows, 'mini', 'asc');
    expect(rows).toEqual(copy);
  });
});

describe('matchesQuery', () => {
  it('ignores case, accents and surrounding spaces', () => {
    expect(matchesQuery('Türkiye', 'turk')).toBe(true);
    expect(matchesQuery('United Kingdom', '  KING ')).toBe(true);
    expect(matchesQuery('Poland', 'pol x')).toBe(false);
    expect(matchesQuery('Poland', '')).toBe(true);
  });
});
