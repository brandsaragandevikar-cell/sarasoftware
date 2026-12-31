import { describe, expect, it } from 'vitest';
import { backupName, LOCAL_URL, localSettings, sourceSettings, withoutRenderSettings } from './localhost';

describe('localhost: a copy of the live system on this PC', () => {
  it('takes the live address apart, so the password never stands in a command line', () => {
    expect(sourceSettings('postgresql://user:p%40ss@dpg-x-a.singapore-postgres.render.com/sara')).toEqual({
      PGHOST: 'dpg-x-a.singapore-postgres.render.com',
      PGPORT: '5432',
      PGUSER: 'user',
      PGPASSWORD: 'p@ss',
      PGDATABASE: 'sara',
      PGSSLMODE: 'require',
    });
  });

  it('refuses an address that is not at Render', () => {
    expect(() => sourceSettings('postgresql://u:p@aws-1.pooler.supabase.com/postgres')).toThrow(/not the External Database URL/);
    expect(() => sourceSettings('postgresql://u:p@render.com.example.org/sara')).toThrow(/not the External Database URL/);
  });

  it('leaves out the column setting that only Render knows, and nothing else', () => {
    const table = 'CREATE TABLE public."Product" (\n    id text NOT NULL\n);\n';
    const other = 'ALTER TABLE ONLY public."Product" ALTER COLUMN id SET STATISTICS 500;\n';
    const render = 'ALTER TABLE ONLY public."Product" ALTER COLUMN id SET (pg_attver=35955248);\n';
    expect(withoutRenderSettings(table + render + other + render)).toBe(table + other);
  });

  it('gives each backup its date and time', () => {
    expect(backupName(new Date(2026, 11, 31, 9, 5))).toBe('sara-db-2026-12-31-0905.dump');
  });

  it('keeps the local programs away from the live system', () => {
    const { server, cms, website } = localSettings('key');
    expect(server.DATABASE_URL).toBe(LOCAL_URL);
    expect(server).toMatchObject({ PAYMENT_GATEWAY_MODE: 'sandbox', SARACRM_MODE: 'sandbox', STORAGE_BUCKET: '', MEILISEARCH_HOST: '' });
    const { UPLOADS_SOURCE_URL: photos, ...others } = server;
    expect(photos).toMatch(/^https:/);
    expect(server.NODE_USE_SYSTEM_CA).toBe('1');
    expect(JSON.stringify([others, cms, website])).not.toMatch(/onrender|supabase/);
  });
});
