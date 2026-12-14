import 'server-only';
import { apiGet, unwrapData } from './client';
import { buildAccumulationTable, type AccumulationTable } from '@/lib/schemes/goldAccumulation';

/** India-wide 22K monthly averages (All India Bullion history) for the Suvarna Samruddhi table. */
export async function getGoldAccumulationTable(): Promise<AccumulationTable> {
  const payload = await apiGet('/gold-accumulation-rates', {
    query: { months: 10 },
    tags: ['gold-accumulation-rates'],
    revalidate: 1800,
  });
  return buildAccumulationTable(unwrapData(payload));
}
