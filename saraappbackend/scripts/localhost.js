'use strict';

/**
 * The live system on this PC, to look at and to try changes on.
 *
 *   npm run localhost:copy    copies the live Render database (sara-db) into a local database
 *   npm run localhost         starts server, CMS and website with that copy
 *
 * Render is only read. The local database has its own Docker container and port, and .env is not used for it.
 */
const { execFileSync, spawn } = require('node:child_process');
const { randomBytes } = require('node:crypto');
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { normalizeRenderDatabaseUrl, promptMaskedDatabaseUrl } = require('./render-prisma-studio');

const BACKEND = path.resolve(__dirname, '..');
const ROOT = path.resolve(BACKEND, '..');
const LIVE_SERVER = 'https://sara-backend-ajvk.onrender.com';

// Reachable from this PC only (127.0.0.1), so the password is no secret
const DB = { container: 'sara-live-copy', image: 'postgres:15', port: 5434, user: 'sara', password: 'local', name: 'sara_live_copy' };
const LOCAL_URL = `postgresql://${DB.user}:${DB.password}@127.0.0.1:${DB.port}/${DB.name}`;

/** Outside the project: the files hold customer data and this repository is public. */
const BACKUPS = path.join(os.homedir(), 'SaraApp-backups');

const say = (text) => process.stdout.write(`${text}\n`);
const docker = (args, options = {}) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...options });
const sql = (query, database = 'postgres') =>
  docker(['exec', DB.container, 'psql', '-U', DB.user, '-d', database, '-v', 'ON_ERROR_STOP=1', '-Atc', query]).trim();

/** The live address as settings for pg_dump, so that the password never stands in a command line. */
function sourceSettings(rawUrl) {
  const { connectionUrl, host } = normalizeRenderDatabaseUrl(rawUrl);
  if (!host.endsWith('.render.com')) {
    throw new Error('This is not the External Database URL of Render. Copy it from sara-db -> Connections.');
  }
  const url = new URL(connectionUrl);
  return {
    PGHOST: url.hostname,
    PGPORT: url.port || '5432',
    PGUSER: decodeURIComponent(url.username),
    PGPASSWORD: decodeURIComponent(url.password),
    PGDATABASE: decodeURIComponent(url.pathname.slice(1)),
    PGSSLMODE: url.searchParams.get('sslmode') || 'require',
  };
}

function backupName(now = new Date()) {
  const two = (n) => String(n).padStart(2, '0');
  const day = [now.getFullYear(), two(now.getMonth() + 1), two(now.getDate())].join('-');
  return `sara-db-${day}-${two(now.getHours())}${two(now.getMinutes())}.dump`;
}

/** Settings of the three programs. They win over .env and .env.local, so nothing on this PC talks to the live system. */
function localSettings(key = randomBytes(24).toString('hex')) {
  const server = 'http://localhost:3000';
  const website = 'http://localhost:5174';
  return {
    server: {
      DATABASE_URL: LOCAL_URL,
      NODE_ENV: 'development',
      PORT: '3000',
      PUBLIC_BACKEND_URL: server,
      WEBSITE_URL: website,
      WEBSITE_API_KEY: key,
      WEBSITE_REVALIDATE_SECRET: key,
      // No real payment, no WhatsApp message to a customer, no upload into the live photo storage
      PAYMENT_GATEWAY_MODE: 'sandbox',
      SARACRM_MODE: 'sandbox',
      STORAGE_ENDPOINT: '',
      STORAGE_BUCKET: '',
      STORAGE_ACCESS_KEY_ID: '',
      STORAGE_SECRET_ACCESS_KEY: '',
      // Photos that this PC does not have are read from the live server
      UPLOADS_SOURCE_URL: LIVE_SERVER,
      // Avast checks secure connections with a certificate that only Windows knows; without this no photo arrives
      NODE_USE_SYSTEM_CA: '1',
      MEILISEARCH_HOST: '',
    },
    cms: { VITE_BACKEND_URL: server, VITE_WEBSITE_URL: website },
    website: {
      API_BASE_URL: `${server}/api`,
      NEXT_PUBLIC_API_URL: `${server}/api`,
      NEXT_PUBLIC_SITE_URL: website,
      WEBSITE_API_KEY: key,
      REVALIDATE_SECRET: key,
      NEXT_PUBLIC_GA_ID: '',
      FORM_WEBHOOK_URL: '',
    },
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function startDatabase() {
  try {
    docker(['info']);
  } catch {
    throw new Error('Docker Desktop is not running. Start it, wait until it says "Engine running", then try again.');
  }
  const exists = docker(['ps', '-a', '--filter', `name=^${DB.container}$`, '--format', '{{.Names}}']).trim();
  if (exists) docker(['start', DB.container]);
  else {
    docker([
      'run', '-d', '--name', DB.container,
      '-e', `POSTGRES_USER=${DB.user}`, '-e', `POSTGRES_PASSWORD=${DB.password}`, '-e', 'POSTGRES_DB=postgres',
      '-p', `127.0.0.1:${DB.port}:5432`, '-v', `${DB.container}-data:/var/lib/postgresql/data`, DB.image,
    ]);
  }
  for (let i = 0; i < 60; i += 1) {
    try {
      // Over the network address: during its first start the database answers on the internal one only
      docker(['exec', DB.container, 'pg_isready', '-h', '127.0.0.1', '-U', DB.user]);
      return;
    } catch {
      await sleep(1000);
    }
  }
  throw new Error('The local database did not start.');
}

const databaseExists = (name) => sql(`select 1 from pg_database where datname = '${name}'`) === '1';

/** Reads the live database into a backup file. */
function saveBackup(settings) {
  fs.mkdirSync(BACKUPS, { recursive: true });
  const file = path.join(BACKUPS, backupName());
  const part = `${file}.part`;
  const names = Object.keys(settings).flatMap((name) => ['-e', name]);
  const out = fs.openSync(part, 'w');
  try {
    docker(['exec', ...names, DB.container, 'pg_dump', '--format=custom', '--no-owner', '--no-acl'], {
      env: { ...process.env, ...settings },
      stdio: ['ignore', out, 'pipe'],
    });
  } catch (err) {
    fs.closeSync(out);
    fs.rmSync(part, { force: true });
    throw new Error(`The live database could not be read:\n${String(err.stderr || err.message).trim()}`);
  }
  fs.closeSync(out);
  fs.renameSync(part, file);
  return file;
}

/** Render puts a setting of its own on every column; a normal PostgreSQL does not know it and stops loading. */
const withoutRenderSettings = (tables) => tables.replace(/^ALTER TABLE ONLY .+ SET \(pg_attver=\d+\);\r?\n/gm, '');

/** Loads a backup file beside the present copy and changes over only when all of it is there. */
function loadBackup(file) {
  const fresh = `${DB.name}_new`;
  sql(`drop database if exists ${fresh}`);
  sql(`create database ${fresh}`);
  const restore = (...args) => {
    const input = fs.openSync(file, 'r');
    try {
      return docker(['exec', '-i', DB.container, 'pg_restore', '--no-owner', '--no-acl', '--exit-on-error', ...args], {
        stdio: [input, 'pipe', 'pipe'],
        maxBuffer: 64 * 1024 * 1024,
      });
    } finally {
      fs.closeSync(input);
    }
  };
  const into = ['-U', DB.user, '-d', fresh];
  try {
    // First the empty tables, as text to correct; then the rows, untouched; then indexes and links between tables
    const tables = withoutRenderSettings(restore('--section=pre-data', '-f', '-'));
    docker(['exec', '-i', DB.container, 'psql', ...into, '-q', '-v', 'ON_ERROR_STOP=1'], { input: tables, stdio: ['pipe', 'pipe', 'pipe'] });
    restore('--section=data', ...into);
    restore('--section=post-data', ...into);
  } catch (err) {
    throw new Error(`The backup could not be loaded:\n${String(err.stderr || err.message).trim()}`);
  }
  sql(`drop database if exists ${DB.name} with (force)`);
  sql(`alter database ${fresh} rename to ${DB.name}`);
}

async function copy() {
  say('=== Copy the live database (sara-db) to this PC ===');
  say('Render is only read. Changes that you made in the local copy are replaced.\n');
  await startDatabase();
  say('In Render: sara-db -> Connections -> External Database URL -> copy.');
  const url = process.env.RENDER_DATABASE_URL || (await promptMaskedDatabaseUrl('Paste it here (right-click), then Enter: '));
  const settings = sourceSettings(url);
  say('\nReading the live database ...');
  const file = saveBackup(settings);
  say(`Backup saved: ${file} (${Math.max(1, Math.round(fs.statSync(file).size / 1024))} KB)`);
  say('Loading it into the local database ...');
  loadBackup(file);
  say('\nDone. Start everything with: npm run localhost');
}

const portIsFree = (port) =>
  new Promise((resolve) => {
    const socket = net.connect({ port, host: 'localhost' });
    socket.once('connect', () => { socket.destroy(); resolve(false); });
    socket.once('error', () => resolve(true));
  });

async function start() {
  for (const port of [3000, 5173, 5174]) {
    if (!(await portIsFree(port))) throw new Error(`Port ${port} is in use. Close the server, CMS or website that already runs, then try again.`);
  }
  await startDatabase();
  if (!databaseExists(DB.name)) throw new Error('There is no copy of the live database yet. Run first: npm run localhost:copy');

  const settings = localSettings();
  const prisma = path.join(BACKEND, 'node_modules/prisma/build/index.js');
  for (const args of [['generate'], ['migrate', 'deploy']]) {
    execFileSync(process.execPath, [prisma, ...args], { cwd: BACKEND, env: { ...process.env, ...settings.server }, stdio: ['ignore', 'ignore', 'inherit'] });
  }

  const programs = [
    { name: 'server ', cwd: BACKEND, args: ['node_modules/@nestjs/cli/bin/nest.js', 'start', '--watch'], env: settings.server },
    { name: 'cms    ', cwd: path.join(ROOT, 'saraappcms'), args: ['node_modules/vite/bin/vite.js', '--port', '5173', '--strictPort'], env: settings.cms },
    { name: 'website', cwd: path.join(ROOT, 'sarawebsite'), args: ['node_modules/next/dist/bin/next', 'dev', '-p', '5174'], env: settings.website },
  ];
  const running = programs.map(({ name, cwd, args, env }) => {
    const child = spawn(process.execPath, args, { cwd, env: { ...process.env, ...env }, stdio: ['ignore', 'pipe', 'pipe'] });
    for (const stream of [child.stdout, child.stderr]) {
      stream.on('data', (chunk) => {
        for (const line of chunk.toString().split(/\r?\n/)) if (line.trim()) say(`[${name}] ${line}`);
      });
    }
    return child;
  });

  let stopping = false;
  const stop = (code) => {
    if (stopping) return;
    stopping = true;
    for (const child of running) {
      try {
        // The server and the website start programs of their own; on Windows only taskkill /T ends those too
        if (process.platform === 'win32') execFileSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
        else child.kill();
      } catch {
        // Already stopped
      }
    }
    process.exit(code);
  };
  running.forEach((child, i) => child.on('exit', () => {
    if (!stopping) say(`\n${programs[i].name.trim()} stopped, so everything stops.`);
    stop(1);
  }));
  process.on('SIGINT', () => stop(0));

  say('\nCMS      http://localhost:5173   (sign in as in the live CMS)');
  say('Website  http://localhost:5174');
  say('Server   http://localhost:3000/api/docs');
  say('Stop everything with Ctrl+C. The first start takes about a minute.\n');
}

if (require.main === module) {
  const command = { copy, start }[process.argv[2]];
  const run = command || (() => Promise.reject(new Error('Use "copy" or "start".')));
  run().catch((err) => {
    process.stderr.write(`\n${err.message}\n`);
    process.exit(1);
  });
}

module.exports = { DB, LOCAL_URL, backupName, databaseExists, loadBackup, localSettings, saveBackup, sourceSettings, startDatabase, withoutRenderSettings };
