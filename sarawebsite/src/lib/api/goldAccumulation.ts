import 'server-only';
import { apiGet, unwrapData } from './client';
import { buildAccumulationTable, type AccumulationTable } from '@/lib/schemes/goldAccumulation';

/** Monthly 22K rates for the Suvarna Samruddhi table, as set in CMS > Website > Gold Rate Table. */
export async function getGoldAccumulationTable(): Promise<AccumulationTable> {
  // Tagged 'website' so a save in the CMS refreshes it straight away.
  const payload = await apiGet('/gold-accumulation-rates', { tags: ['website', 'gold-accumulation-rates'], revalidate: 300 });
  return buildAccumulationTable(unwrapData(payload));
}
