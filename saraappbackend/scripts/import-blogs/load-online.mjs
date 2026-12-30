/**
 * Step 2 of 2 for the live system: stores the articles that prepare.mjs made as drafts, through the CMS of the server.
 *
 *   node --use-system-ca scripts/import-blogs/load-online.mjs "<folder with the downloaded blogs>" [address of the server]
 *
 * --use-system-ca: Avast on the office computer checks web traffic with its own certificate, which only Windows knows.
 * Asks for a CMS login. The password is not shown, not saved and only sent to the server. Running it again adds only
 * what is missing. For the database of this computer use load.mjs.
 */
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { onlineServices } from './online.mjs';
import { storeArticles } from './store.mjs';

const stop = (text) => {
  console.error(text);
  process.exit(1);
};
const [folder, server = 'https://sara-backend-ajvk.onrender.com'] = process.argv.slice(2);
const prepared = path.resolve(folder ?? '', 'prepared');
if (!folder || !existsSync(path.join(prepared, 'articles.json'))) stop('Usage: node scripts/import-blogs/load-online.mjs "<folder with the downloaded blogs>"\nRun prepare.mjs first.');
const data = JSON.parse(await readFile(path.join(prepared, 'articles.json'), 'utf8'));
const { hostname, origin } = new URL(server);
const isLocal = ['localhost', '127.0.0.1'].includes(hostname);

console.log(`Stores ${data.articles.length} old articles as DRAFTS on ${hostname}. Visitors do not see drafts.`);
let storage;
for (let tries = 1; !storage; tries++) {
  try {
    storage = await (await fetch(`${origin}/api/storage/status`, { signal: AbortSignal.timeout(60_000) })).json();
  } catch (err) {
    console.log(`No answer from the server (${err.cause?.code ?? err.cause?.message ?? err.message}).`);
    if (tries === 3) stop('Try again in a minute. Nothing stored.');
    await new Promise((done) => setTimeout(done, 5000));
  }
}
// Without cloud storage the photos would be gone after the next restart of the server
if (!isLocal && storage.data?.storage !== 'ok') stop(`The photo storage of the server is not ready (${storage.data?.storage}). Nothing stored.`);

let hidden = false;
const output = new Writable({
  write(chunk, encoding, done) {
    if (!hidden) process.stdout.write(chunk, encoding);
    done();
  },
});
const terminal = createInterface({ input: process.stdin, output, terminal: true });
terminal.on('SIGINT', () => stop('\nStopped. Nothing stored.'));
const email = (await terminal.question('CMS email: ')).trim();
process.stdout.write('CMS password (not shown while you type): ');
hidden = true;
const password = await terminal.question('');
hidden = false;
terminal.close();
console.log('\n');

try {
  const services = await onlineServices(`${origin}/api`, { email, password });
  const count = await storeArticles(services, data, (name) => readFile(path.join(prepared, 'photos', name)), console.log);
  console.log(`\nFinished. New: ${count.articles} drafts, ${count.categories} categories, ${count.photos} photos. There already: ${count.skipped} articles.`);
} catch (err) {
  stop(`\n${err.message}\nStopped. What is stored stays; run the same command again and it goes on from there.`);
}
