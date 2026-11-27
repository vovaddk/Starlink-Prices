import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { RawBlock } from './prices';

/** Reads the saved Starlink pricing dataset (build time only). */
export async function readDataset(): Promise<RawBlock[]> {
  // Resolved from the project root: the build runs there, and bundling moves this module.
  const file = resolve(process.cwd(), 'src/data/landing-prices.json');
  return JSON.parse(await readFile(file, 'utf8')) as RawBlock[];
}
