import snapshot from '../data/rates.json';
import type { Rates } from './prices';

export interface RatesResult {
  base: 'EUR';
  /** ISO timestamp of the provider's last update. */
  updatedAt: string;
  source: 'live' | 'snapshot';
  rates: Rates;
}

/** Currencies the build needs: kit source currencies plus the display currencies. */
const REQUIRED = Object.keys(snapshot.rates);

interface ApiResponse {
  result?: string;
  time_last_update_unix?: number;
  conversion_rates?: Record<string, number>;
}

const fromSnapshot = (): RatesResult => ({
  base: 'EUR',
  updatedAt: snapshot.updatedAt,
  source: 'snapshot',
  rates: snapshot.rates,
});

/**
 * Loads EUR-based exchange rates at build time.
 *
 * Reads the ExchangeRate-API key from `EXCHANGE_RATE_API_KEY`. Without a key,
 * or when the request fails, it returns the committed snapshot so local and CI
 * builds still work. The key is used only here, on the build machine; it is
 * never written to the page.
 */
export async function loadRates(
  env: Record<string, string | undefined> = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<RatesResult> {
  const key = env.EXCHANGE_RATE_API_KEY?.trim();
  if (!key) return fromSnapshot();

  try {
    const res = await fetchImpl(
      `https://v6.exchangerate-api.com/v6/${encodeURIComponent(key)}/latest/EUR`,
      { signal: AbortSignal.timeout(10_000) },
    );
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as ApiResponse;
    const all = data.conversion_rates;
    if (data.result !== 'success' || !all) throw new Error('unexpected response');

    const rates: Rates = {};
    for (const code of REQUIRED) {
      const rate = all[code];
      if (typeof rate !== 'number' || !(rate > 0)) throw new Error(`missing rate for ${code}`);
      rates[code] = rate;
    }
    rates.EUR = 1;
    const updatedAt = data.time_last_update_unix
      ? new Date(data.time_last_update_unix * 1000).toISOString()
      : new Date().toISOString();
    return { base: 'EUR', updatedAt, source: 'live', rates };
  } catch (error) {
    // Never log the request URL: it contains the key.
    const reason = error instanceof Error ? error.message : 'unknown error';
    console.warn(`[rates] live rates unavailable (${reason}); using the committed snapshot.`);
    return fromSnapshot();
  }
}
