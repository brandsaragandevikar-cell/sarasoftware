'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');

const DEFAULT_STUDIO_PORT = 5555;
const MAX_PORT = 65535;
const RENDER_HOST_SUFFIX = '.render.com';
const RENDER_INTERNAL_HOST_PATTERN = /^dpg-[a-z0-9-]+$/i;

/**
 * Strips matching outer quotes and surrounding whitespace.
 * @param {string} value
 * @returns {string}
 */
function stripSurroundingQuotes(value) {
  let result = value.trim();
  while (
    result.length >= 2 &&
    ((result.startsWith('"') && result.endsWith('"')) ||
      (result.startsWith("'") && result.endsWith("'")))
  ) {
    result = result.slice(1, -1).trim();
  }
  return result;
}

/**
 * Cleans common copy-paste prefixes (quotes, DATABASE_URL=, psql) from a pasted URL.
 * @param {string} rawInput
 * @returns {string}
 */
function extractUrlCandidate(rawInput) {
  if (typeof rawInput !== 'string') {
    throw new Error('Database URL must be provided as text.');
  }

  let candidate = stripSurroundingQuotes(rawInput);
  if (!candidate) {
    throw new Error('Database URL cannot be empty.');
  }

  if (/^<.*>$/.test(candidate) || /paste\s+external\s+database\s+url/i.test(candidate)) {
    throw new Error(
      'Please paste your real External Database URL from Render (sara-db -> Connections), not the placeholder text.',
    );
  }

  if (/^PGPASSWORD=/i.test(candidate) || /^psql\s+-/i.test(candidate)) {
    throw new Error(
      'That looks like the PSQL command. Copy the "External Database URL" field instead (starts with postgresql://).',
    );
  }

  if (/^DATABASE_URL\s*=/i.test(candidate)) {
    candidate = stripSurroundingQuotes(candidate.replace(/^DATABASE_URL\s*=/i, ''));
  }

  if (/^psql\s+/i.test(candidate)) {
    candidate = stripSurroundingQuotes(candidate.replace(/^psql\s+/i, ''));
  }

  if (!candidate) {
    throw new Error('Database URL cannot be empty.');
  }

  return candidate;
}

/**
 * Validates and normalizes a Render PostgreSQL External Database URL for Prisma Studio.
 * Automatically appends sslmode=require for Render hosts if no sslmode parameter is present.
 * @param {string} rawInput
 * @returns {{ connectionUrl: string, host: string, database: string, sslAdded: boolean }}
 */
function normalizeRenderDatabaseUrl(rawInput) {
  const candidate = extractUrlCandidate(rawInput);

  let parsed;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new Error(
      'Invalid database URL format. Copy the full External Database URL starting with postgresql:// from Render.',
    );
  }

  if (parsed.protocol !== 'postgresql:' && parsed.protocol !== 'postgres:') {
    throw new Error('Unsupported database protocol. Expected postgresql:// or postgres://.');
  }

  if (!parsed.hostname) {
    throw new Error('Database URL is missing a hostname.');
  }

  const normalizedHost = parsed.hostname.toLowerCase();
  if (RENDER_INTERNAL_HOST_PATTERN.test(normalizedHost)) {
    throw new Error(
      'That looks like Render\'s Internal Database URL. Copy the "External Database URL" from Render -> sara-db -> Connections.',
    );
  }

  if (!parsed.username) {
    throw new Error('Database URL is missing a username.');
  }

  if (normalizedHost.endsWith(RENDER_HOST_SUFFIX) && !parsed.password) {
    throw new Error('Render External Database URL is missing its password.');
  }

  const database = parsed.pathname.replace(/^\/+/, '');
  if (!database) {
    throw new Error('Database URL is missing the database name.');
  }

  let sslAdded = false;
  if (normalizedHost.endsWith(RENDER_HOST_SUFFIX) && !parsed.searchParams.has('sslmode')) {
    parsed.searchParams.set('sslmode', 'require');
    sslAdded = true;
  }

  return {
    connectionUrl: parsed.toString(),
    host: parsed.hostname,
    database,
    sslAdded,
  };
}

/**
 * Replaces the password in a PostgreSQL URL with **** so logs never expose credentials.
 * @param {string} databaseUrl
 * @returns {string}
 */
function maskDatabaseUrl(databaseUrl) {
  try {
    const parsed = new URL(databaseUrl);
    if (parsed.password) {
      parsed.password = '****';
    }
    return parsed.toString();
  } catch {
    return '<invalid database URL>';
  }
}

/**
 * Validates a TCP port number string.
 * @param {string} rawPort
 * @returns {number}
 */
function parsePort(rawPort) {
  if (!/^\d+$/.test(rawPort)) {
    throw new Error(`Invalid port "${rawPort}". Expected a number between 1 and ${MAX_PORT}.`);
  }
  const port = Number(rawPort);
  if (!Number.isInteger(port) || port < 1 || port > MAX_PORT) {
    throw new Error(`Invalid port "${rawPort}". Expected a number between 1 and ${MAX_PORT}.`);
  }
  return port;
}

/**
 * Parses safe Prisma Studio flags passed to this launcher.
 * Rejects passing connection URLs on the CLI so credentials stay out of shell history.
 * @param {string[]} argv
 * @returns {{ help: boolean, port: number, studioArgs: string[] }}
 */
function parseStudioCliArgs(argv) {
  let help = false;
  let port = DEFAULT_STUDIO_PORT;
  const studioArgs = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];

    if (arg === '-h' || arg === '--help') {
      help = true;
      continue;
    }

    if (arg === '-p' || arg === '--port') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`Missing value for ${arg}.`);
      }
      port = parsePort(value);
      studioArgs.push(arg, String(port));
      i += 1;
      continue;
    }

    if (arg.startsWith('--port=')) {
      port = parsePort(arg.slice('--port='.length));
      studioArgs.push(`--port=${port}`);
      continue;
    }

    if (arg === '-b' || arg === '--browser' || arg === '-n' || arg === '--hostname') {
      const value = argv[i + 1];
      if (!value) {
        throw new Error(`Missing value for ${arg}.`);
      }
      studioArgs.push(arg, value);
      i += 1;
      continue;
    }

    if (arg.startsWith('--browser=') || arg.startsWith('--hostname=')) {
      studioArgs.push(arg);
      continue;
    }

    if (arg === '--url' || arg.startsWith('--url=')) {
      throw new Error(
        'Do not pass database URLs as CLI arguments. Run the script and paste the URL at the masked prompt (or set RENDER_DATABASE_URL in your shell).',
      );
    }

    throw new Error(`Unsupported option "${arg}". Run with --help to see supported options.`);
  }

  return { help, port, studioArgs };
}

/**
 * Resolves and verifies the local Prisma CLI entrypoint and schema path.
 * @param {string} backendDir
 * @returns {{ prismaCliPath: string, schemaPath: string }}
 */
function resolvePrismaPaths(backendDir) {
  const prismaCliPath = path.join(backendDir, 'node_modules', 'prisma', 'build', 'index.js');
  const schemaPath = path.join(backendDir, 'prisma', 'schema.prisma');

  if (!fs.existsSync(prismaCliPath)) {
    throw new Error(
      `Prisma CLI not found at ${prismaCliPath}. Run "npm install" inside saraappbackend first.`,
    );
  }

  if (!fs.existsSync(schemaPath)) {
    throw new Error(`Prisma schema not found at ${schemaPath}.`);
  }

  return { prismaCliPath, schemaPath };
}

/**
 * Prints usage help for the Render Prisma Studio launcher.
 */
function printHelp() {
  process.stdout.write(
    [
      'Open Prisma Studio against the live Render database (sara-db) without changing .env.',
      '',
      'Usage:',
      '  npm run studio:render [-- [options]]',
      '  open-render-prisma-studio.bat [options]',
      '',
      'Options:',
      '  -p, --port <number>       Port for Prisma Studio (default: 5555)',
      '  -b, --browser <name>      Browser to open (e.g. chrome, firefox, none)',
      '  -n, --hostname <host>     Hostname to bind Prisma Studio to',
      '  -h, --help                Show this help message',
      '',
      'Environment:',
      '  RENDER_DATABASE_URL       Optional URL override (if omitted, prompts securely at runtime)',
      '',
    ].join('\n'),
  );
}

/**
 * Reads a database URL from stdin, masking typed/pasted characters with '*' on TTY consoles.
 * @param {string} promptText
 * @returns {Promise<string>}
 */
function promptMaskedDatabaseUrl(promptText) {
  if (!process.stdin.isTTY) {
    return new Promise((resolve, reject) => {
      process.stdout.write(promptText);
      let buffer = '';
      let settled = false;

      const cleanup = () => {
        process.stdin.removeListener('data', onData);
        process.stdin.removeListener('end', onEnd);
        process.stdin.removeListener('error', onError);
        process.stdin.pause();
      };

      const onData = (chunk) => {
        buffer += chunk.toString('utf8');
        const newlineIndex = buffer.search(/[\r\n]/);
        if (newlineIndex !== -1 && !settled) {
          settled = true;
          cleanup();
          resolve(buffer.slice(0, newlineIndex));
        }
      };

      const onEnd = () => {
        if (!settled) {
          settled = true;
          cleanup();
          resolve(buffer);
        }
      };

      const onError = (err) => {
        if (!settled) {
          settled = true;
          cleanup();
          reject(err);
        }
      };

      process.stdin.resume();
      process.stdin.on('data', onData);
      process.stdin.on('end', onEnd);
      process.stdin.on('error', onError);
    });
  }

  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    const wasRaw = Boolean(stdin.isRaw);
    let buffer = '';
    let settled = false;

    const cleanup = () => {
      stdin.removeListener('data', onData);
      stdin.removeListener('error', onError);
      if (stdin.isTTY && typeof stdin.setRawMode === 'function') {
        stdin.setRawMode(wasRaw);
      }
      stdin.pause();
    };

    const finish = (value) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      process.stdout.write('\n');
      resolve(value);
    };

    const onError = (err) => {
      if (settled) {
        return;
      }
      settled = true;
      cleanup();
      reject(err);
    };

    const onData = (chunk) => {
      const text = chunk.toString('utf8');
      for (let i = 0; i < text.length; i += 1) {
        const ch = text[i];
        const code = ch.charCodeAt(0);

        if (ch === '\u0003') {
          if (!settled) {
            settled = true;
            cleanup();
            process.stdout.write('\nCancelled.\n');
            process.exit(130);
          }
          return;
        }

        if (ch === '\r' || ch === '\n') {
          finish(buffer);
          return;
        }

        if (ch === '\u0008' || ch === '\u007f') {
          if (buffer.length > 0) {
            buffer = buffer.slice(0, -1);
            process.stdout.write('\b \b');
          }
          continue;
        }

        if (ch === '\u0016') {
          process.stdout.write(
            `\n(Paste with right-click or Ctrl+Shift+V)\n${promptText}${'*'.repeat(buffer.length)}`,
          );
          continue;
        }

        if (code >= 32) {
          buffer += ch;
          process.stdout.write('*');
        }
      }
    };

    process.stdout.write(promptText);
    stdin.resume();
    stdin.setRawMode(true);
    stdin.on('data', onData);
    stdin.on('error', onError);
  });
}

/**
 * Spawns Prisma Studio with DATABASE_URL overridden only for the child process.
 * @param {{ backendDir: string, prismaCliPath: string, schemaPath: string, connectionUrl: string, studioArgs: string[] }} options
 * @returns {Promise<number>}
 */
function spawnPrismaStudio({ backendDir, prismaCliPath, schemaPath, connectionUrl, studioArgs }) {
  return new Promise((resolve, reject) => {
    const child = spawn(
      process.execPath,
      [prismaCliPath, 'studio', '--schema', schemaPath, ...studioArgs],
      {
        cwd: backendDir,
        env: {
          ...process.env,
          CHECKPOINT_DISABLE: process.env.CHECKPOINT_DISABLE ?? '1',
          DATABASE_URL: connectionUrl,
        },
        stdio: 'inherit',
      },
    );

    const forwardSigint = () => {
      if (!child.killed) {
        child.kill('SIGINT');
      }
    };
    process.on('SIGINT', forwardSigint);

    child.on('error', (err) => {
      process.removeListener('SIGINT', forwardSigint);
      reject(err);
    });

    child.on('exit', (code, signal) => {
      process.removeListener('SIGINT', forwardSigint);
      if (signal) {
        resolve(1);
        return;
      }
      resolve(code ?? 0);
    });
  });
}

/**
 * CLI entry point.
 * @returns {Promise<void>}
 */
async function main() {
  const { help, port, studioArgs } = parseStudioCliArgs(process.argv.slice(2));
  if (help) {
    printHelp();
    return;
  }

  const backendDir = path.resolve(__dirname, '..');
  const { prismaCliPath, schemaPath } = resolvePrismaPaths(backendDir);

  process.stdout.write(
    [
      '=== Render Live Database -> Prisma Studio (sara-db) ===',
      'Before continuing:',
      '  1. In Render dashboard, open sara-db -> Networking -> Access Control and allow your current IP.',
      '  2. Copy the External Database URL from sara-db -> Connections.',
      '  3. Note: Edits in Prisma Studio modify the LIVE database immediately. Local .env is NOT modified.',
      '',
    ].join('\n'),
  );

  const envUrl = process.env.RENDER_DATABASE_URL;
  const rawUrl =
    envUrl && envUrl.trim()
      ? envUrl
      : await promptMaskedDatabaseUrl(
          'Paste Render External Database URL (masked, right-click or Ctrl+V, then Enter): ',
        );

  const normalized = normalizeRenderDatabaseUrl(rawUrl);
  const masked = maskDatabaseUrl(normalized.connectionUrl);

  process.stdout.write('\n');
  process.stdout.write(`Target: ${masked}\n`);
  if (normalized.sslAdded) {
    process.stdout.write('SSL: Added ?sslmode=require automatically for Render external connection.\n');
  }
  process.stdout.write(`Starting Prisma Studio on http://localhost:${port} (Ctrl+C to stop)...\n\n`);

  const exitCode = await spawnPrismaStudio({
    backendDir,
    prismaCliPath,
    schemaPath,
    connectionUrl: normalized.connectionUrl,
    studioArgs,
  });

  if (exitCode !== 0) {
    process.exitCode = exitCode;
  }
}

if (require.main === module) {
  main().catch((err) => {
    const message = err instanceof Error ? err.message : String(err);
    process.stderr.write(`\nError: ${message}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  DEFAULT_STUDIO_PORT,
  stripSurroundingQuotes,
  extractUrlCandidate,
  normalizeRenderDatabaseUrl,
  maskDatabaseUrl,
  parsePort,
  parseStudioCliArgs,
  resolvePrismaPaths,
  promptMaskedDatabaseUrl,
};
