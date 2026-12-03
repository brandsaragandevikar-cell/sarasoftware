import * as fs from 'node:fs';
import * as path from 'node:path';

let defaultEnvLoaded = false;

/**
 * Parses dotenv key=value lines and populates unset environment variables.
 */
export function parseEnvContent(
  content: string,
  targetEnv: Record<string, string | undefined> = process.env,
): number {
  let count = 0;
  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    const eqIdx = trimmed.indexOf('=');
    if (eqIdx <= 0) continue;

    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();

    if (
      (value.startsWith('"') && value.endsWith('"') && value.length >= 2) ||
      (value.startsWith("'") && value.endsWith("'") && value.length >= 2)
    ) {
      value = value.slice(1, -1);
    }

    if (key && targetEnv[key] === undefined) {
      targetEnv[key] = value;
      count += 1;
    }
  }
  return count;
}

/**
 * Loads the nearest backend `.env` file regardless of whether the server was launched from repo root or `backend/`.
 */
export function loadBackendEnv(
  candidates?: string[],
  targetEnv: Record<string, string | undefined> = process.env,
): string | null {
  if (!candidates && defaultEnvLoaded && targetEnv.DATABASE_URL) {
    return null;
  }

  const searchPaths = candidates ?? [
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'backend', '.env'),
    path.resolve(__dirname, '..', '..', '.env'),
    path.resolve(__dirname, '..', '..', '..', '.env'),
  ];

  for (const candidate of searchPaths) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      const content = fs.readFileSync(candidate, 'utf8');
      parseEnvContent(content, targetEnv);
      if (!candidates) {
        defaultEnvLoaded = true;
      }
      return candidate;
    }
  }

  if (!candidates) {
    defaultEnvLoaded = true;
  }
  return null;
}

if (process.env.NODE_ENV !== 'test') {
  loadBackendEnv();
}
