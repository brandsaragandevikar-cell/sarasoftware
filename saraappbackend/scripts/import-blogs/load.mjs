/**
 * Step 2 of 2: stores the articles that prepare.mjs made as drafts. Nobody sees them before staff make them Active.
 *
 *   npm run build
 *   node scripts/import-blogs/load.mjs "<folder with the downloaded blogs>"          shows where they would go, and stops
 *   node scripts/import-blogs/load.mjs "<folder with the downloaded blogs>" --yes    stores them
 *
 * Uses DATABASE_URL and the STORAGE_... settings of the server (.env). A DATABASE_URL given on the command line is used
 * together with the STORAGE_... settings given there, never with those of .env. Running it again adds nothing twice.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { storeArticles } from './store.mjs';

const stop = (text) => {
  console.error(text);
  process.exit(1);
};
const [folder, ...options] = process.argv.slice(2);
const prepared = path.resolve(folder ?? '', 'prepared');
if (!folder || !existsSync(path.join(prepared, 'articles.json'))) stop('Usage: node scripts/import-blogs/load.mjs "<folder with the downloaded blogs>" [--yes]\nRun prepare.mjs first.');

// Photos are saved in public/uploads of the folder the server runs in
process.chdir(path.join(import.meta.dirname, '../..'));
const given = Boolean(process.env.DATABASE_URL);
if (given) for (const name of ['ENDPOINT', 'BUCKET', 'REGION', 'ACCESS_KEY_ID', 'SECRET_ACCESS_KEY']) process.env[`STORAGE_${name}`] ??= '';
const server = path.resolve(process.env.SERVER_DIST ?? 'dist');
if (!existsSync(path.join(server, 'website/website.module.js'))) stop('Run "npm run build" first.');
const require = createRequire(import.meta.url);
require(path.join(server, 'config/load-env.js')).loadBackendEnv();
if (!process.env.DATABASE_URL) stop('DATABASE_URL is not set.');

const { hostname, pathname } = new URL(process.env.DATABASE_URL);
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(hostname);
const bucket = process.env.STORAGE_BUCKET;
console.log(`Database: ${pathname.slice(1)} on ${hostname}${isLocal ? ' (this computer)' : ' (NOT this computer)'}`);
console.log(`Photos:   ${bucket ? `cloud storage, bucket ${bucket}` : 'folder public/uploads on this computer'}`);
if (isLocal === Boolean(bucket)) stop('Database and photos must be in the same place: both in the cloud, or both on this computer.');
if (!options.includes('--yes')) stop('Nothing stored. Add --yes to store the articles there.');

const { NestFactory } = require('@nestjs/core');
const { WebsiteModule } = require(path.join(server, 'website/website.module.js'));
const { WebsiteContentService } = require(path.join(server, 'website/website-content.service.js'));
const { WebsiteMediaService } = require(path.join(server, 'website/website-media.service.js'));

// Only the website part of the server, without a web address and without its background work
const app = await NestFactory.createApplicationContext(WebsiteModule, { logger: ['error', 'warn'] });
try {
  const data = JSON.parse(await readFile(path.join(prepared, 'articles.json'), 'utf8'));
  const services = { content: app.get(WebsiteContentService), media: app.get(WebsiteMediaService) };
  const count = await storeArticles(services, data, (name) => readFile(path.join(prepared, 'photos', name)), console.log);
  console.log(`\nNew: ${count.articles} drafts, ${count.categories} categories, ${count.photos} photos. There already: ${count.skipped} articles.`);
} finally {
  await app.close();
}
