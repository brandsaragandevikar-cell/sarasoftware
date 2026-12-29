// Run after `npm run build`: the live files must not contain a demo login. Prints file names only.
import { readFileSync, readdirSync } from 'node:fs';
import { DEMO_LOGINS } from '../src/config/demoLogins.ts';

const dist = new URL('../dist/', import.meta.url);
const values = Object.values(DEMO_LOGINS).flatMap((login) => [login.identifier, login.secret]);
const files = readdirSync(dist, { recursive: true, encoding: 'utf8' }).filter((path) => /\.(js|css|html|map)$/.test(path));
const found = files.filter((path) => {
  const text = readFileSync(new URL(path.replaceAll('\\', '/'), dist), 'utf8');
  return text.includes('Quick Demo Roles') || values.some((value) => text.includes(value));
});
if (files.length === 0 || found.length > 0) {
  console.error(files.length === 0 ? 'dist is empty' : `Demo logins found in: ${found.join(', ')}`);
  process.exit(1);
}
console.log(`No demo logins in ${files.length} files`);
