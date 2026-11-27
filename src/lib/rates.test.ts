import { afterEach, describe, expect, it, vi } from 'vitest';
import snapshot from '../data/rates.json';
import { loadRates } from './rates';

const ok = (body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status: 200 })) as Promise<Response>;

const liveRates = Object.fromEntries(Object.keys(snapshot.rates).map((c) => [c, 2]));

afterEach(() => vi.restoreAllMocks());

describe('loadRates', () => {
  it('uses the committed snapshot when no key is set, without any request', async () => {
    const fetchImpl = vi.fn<typeof fetch>();
    const result = await loadRates({}, fetchImpl);
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(result.source).toBe('snapshot');
    expect(result.rates).toEqual(snapshot.rates);
  });

  it('fetches live rates with the key from the environment', async () => {
    const fetchImpl = vi.fn<typeof fetch>(() =>
      ok({ result: 'success', time_last_update_unix: 1_700_000_000, conversion_rates: liveRates }),
    );
    const result = await loadRates({ EXCHANGE_RATE_API_KEY: 'test-key' }, fetchImpl);
    expect(String(fetchImpl.mock.calls[0]?.[0])).toBe(
      'https://v6.exchangerate-api.com/v6/test-key/latest/EUR',
    );
    expect(result.source).toBe('live');
    expect(result.rates.USD).toBe(2);
    expect(result.rates.EUR).toBe(1);
    expect(result.updatedAt).toBe('2023-11-14T22:13:20.000Z');
  });

  it('falls back to the snapshot on an API error and never logs the key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchImpl = vi.fn<typeof fetch>(() =>
      ok({ result: 'error', 'error-type': 'invalid-key' }),
    );
    const result = await loadRates({ EXCHANGE_RATE_API_KEY: 'secret-key' }, fetchImpl);
    expect(result.source).toBe('snapshot');
    expect(warn).toHaveBeenCalledOnce();
    expect(String(warn.mock.calls[0]?.[0])).not.toContain('secret-key');
  });

  it('falls back when a required currency is missing', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchImpl = vi.fn<typeof fetch>(() =>
      ok({ result: 'success', conversion_rates: { EUR: 1, USD: 1.1 } }),
    );
    expect((await loadRates({ EXCHANGE_RATE_API_KEY: 'k' }, fetchImpl)).source).toBe('snapshot');
  });

  it('falls back on a network failure', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fetchImpl = vi.fn<typeof fetch>(() => Promise.reject(new TypeError('fetch failed')));
    expect((await loadRates({ EXCHANGE_RATE_API_KEY: 'k' }, fetchImpl)).source).toBe('snapshot');
  });
});
