import { spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_STUDIO_PORT,
  extractUrlCandidate,
  maskDatabaseUrl,
  normalizeRenderDatabaseUrl,
  parsePort,
  parseStudioCliArgs,
  resolvePrismaPaths,
  stripSurroundingQuotes,
} from './render-prisma-studio';

describe('render-prisma-studio', () => {
  describe('stripSurroundingQuotes', () => {
    it('removes matching single or double quotes and outer whitespace', () => {
      expect(stripSurroundingQuotes('  "postgresql://u:p@h/db"  ')).toBe('postgresql://u:p@h/db');
      expect(stripSurroundingQuotes(" 'postgresql://u:p@h/db' ")).toBe('postgresql://u:p@h/db');
      expect(stripSurroundingQuotes('  postgresql://u:p@h/db  ')).toBe('postgresql://u:p@h/db');
    });
  });

  describe('extractUrlCandidate', () => {
    it('strips DATABASE_URL= and psql prefixes cleanly', () => {
      expect(extractUrlCandidate('DATABASE_URL="postgresql://u:p@h/db"')).toBe(
        'postgresql://u:p@h/db',
      );
      expect(extractUrlCandidate("psql 'postgresql://u:p@h/db'")).toBe('postgresql://u:p@h/db');
    });

    it('rejects empty, placeholder, and PSQL command strings', () => {
      expect(() => extractUrlCandidate('   ')).toThrow(/cannot be empty/i);
      expect(() => extractUrlCandidate('<paste External Database URL here>')).toThrow(
        /placeholder/i,
      );
      expect(() =>
        extractUrlCandidate('PGPASSWORD=secret psql -h dpg-abc.singapore-postgres.render.com'),
      ).toThrow(/PSQL command/i);
    });
  });

  describe('normalizeRenderDatabaseUrl', () => {
    it('appends sslmode=require for Render External URLs when missing', () => {
      const result = normalizeRenderDatabaseUrl(
        'postgresql://sara_user:s3cr3tPass@dpg-12345-a.singapore-postgres.render.com/sara_db',
      );

      expect(result.host).toBe('dpg-12345-a.singapore-postgres.render.com');
      expect(result.database).toBe('sara_db');
      expect(result.sslAdded).toBe(true);
      expect(result.connectionUrl).toBe(
        'postgresql://sara_user:s3cr3tPass@dpg-12345-a.singapore-postgres.render.com/sara_db?sslmode=require',
      );
    });

    it('preserves existing sslmode parameter and percent-encoded credentials', () => {
      const result = normalizeRenderDatabaseUrl(
        'postgres://sara_user:pass%40123@dpg-12345-a.singapore-postgres.render.com:5432/sara_db?sslmode=verify-full&schema=public',
      );

      expect(result.sslAdded).toBe(false);
      expect(result.connectionUrl).toBe(
        'postgres://sara_user:pass%40123@dpg-12345-a.singapore-postgres.render.com:5432/sara_db?sslmode=verify-full&schema=public',
      );
    });

    it('rejects Render Internal Database URLs with actionable guidance', () => {
      expect(() =>
        normalizeRenderDatabaseUrl('postgresql://sara_user:pass@dpg-12345-a/sara_db'),
      ).toThrow(/Internal Database URL/i);
    });

    it('rejects non-postgres schemes, missing database names, and Render URLs missing passwords', () => {
      expect(() => normalizeRenderDatabaseUrl('mysql://user:pass@example.com/db')).toThrow(
        /Unsupported database protocol/i,
      );
      expect(() =>
        normalizeRenderDatabaseUrl(
          'postgresql://user:pass@dpg-12345-a.singapore-postgres.render.com/',
        ),
      ).toThrow(/missing the database name/i);
      expect(() =>
        normalizeRenderDatabaseUrl(
          'postgresql://user@dpg-12345-a.singapore-postgres.render.com/sara_db',
        ),
      ).toThrow(/missing its password/i);
    });
  });

  describe('maskDatabaseUrl', () => {
    it('masks the password without exposing secrets', () => {
      expect(
        maskDatabaseUrl(
          'postgresql://sara_user:SuperSecret123@dpg-12345-a.singapore-postgres.render.com/sara_db?sslmode=require',
        ),
      ).toBe(
        'postgresql://sara_user:****@dpg-12345-a.singapore-postgres.render.com/sara_db?sslmode=require',
      );
    });

    it('returns a safe placeholder for malformed strings', () => {
      expect(maskDatabaseUrl('not-a-valid-url-with-secret-token')).toBe('<invalid database URL>');
    });
  });

  describe('parsePort and parseStudioCliArgs', () => {
    it('parses default and custom Prisma Studio flags', () => {
      expect(parsePort('5555')).toBe(5555);
      expect(parseStudioCliArgs([])).toEqual({
        help: false,
        port: DEFAULT_STUDIO_PORT,
        studioArgs: [],
      });
      expect(parseStudioCliArgs(['--port', '5556', '--browser', 'none'])).toEqual({
        help: false,
        port: 5556,
        studioArgs: ['--port', '5556', '--browser', 'none'],
      });
      expect(parseStudioCliArgs(['--port=5557', '--hostname=127.0.0.1'])).toEqual({
        help: false,
        port: 5557,
        studioArgs: ['--port=5557', '--hostname=127.0.0.1'],
      });
      expect(parseStudioCliArgs(['--help'])).toEqual({
        help: true,
        port: DEFAULT_STUDIO_PORT,
        studioArgs: [],
      });
    });

    it('rejects invalid ports, unknown flags, and --url CLI flags', () => {
      expect(() => parsePort('0')).toThrow(/Invalid port/i);
      expect(() => parsePort('70000')).toThrow(/Invalid port/i);
      expect(() => parsePort('abc')).toThrow(/Invalid port/i);
      expect(() => parseStudioCliArgs(['--url', 'postgresql://u:p@h/db'])).toThrow(
        /Do not pass database URLs as CLI arguments/i,
      );
      expect(() => parseStudioCliArgs(['--unknown'])).toThrow(/Unsupported option/i);
    });
  });

  describe('resolvePrismaPaths', () => {
    it('resolves the real backend Prisma CLI and schema', () => {
      const backendDir = path.resolve(__dirname, '..');
      const resolved = resolvePrismaPaths(backendDir);
      expect(resolved.prismaCliPath).toBe(
        path.join(backendDir, 'node_modules', 'prisma', 'build', 'index.js'),
      );
      expect(resolved.schemaPath).toBe(path.join(backendDir, 'prisma', 'schema.prisma'));
    });

    it('throws when Prisma CLI or schema is missing', () => {
      const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sara-prisma-paths-'));
      try {
        expect(() => resolvePrismaPaths(tmpDir)).toThrow(/Prisma CLI not found/i);
      } finally {
        fs.rmSync(tmpDir, { recursive: true, force: true });
      }
    });
  });

  describe('CLI subprocess behavior', () => {
    const scriptPath = path.resolve(__dirname, 'render-prisma-studio.js');

    it('prints usage help without requiring a database URL', () => {
      const result = spawnSync(process.execPath, [scriptPath, '--help'], {
        encoding: 'utf8',
      });

      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Usage:');
      expect(result.stdout).toContain('npm run studio:render');
    });

    it('rejects a piped Render internal URL without leaking the password', () => {
      const secretPass = 'SuperSecretShouldNotAppearInLogs99';
      const result = spawnSync(process.execPath, [scriptPath], {
        input: `postgresql://sara_user:${secretPass}@dpg-12345-a/sara_db\n`,
        encoding: 'utf8',
      });

      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Internal Database URL');
      expect(result.stdout).not.toContain(secretPass);
      expect(result.stderr).not.toContain(secretPass);
    });
  });
});
