import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { movedCollectionRedirects } from '../src/lib/catalog/moved-collections.ts';

const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');

describe('collections', () => {
  it('forward the old address of the bridal collection for good', () => {
    assert.deepEqual(movedCollectionRedirects(), [{ source: '/collections/bridal-2026', destination: '/collections/bridal', permanent: true }]);
    assert.match(read('../next.config.ts'), /\.\.\.movedCollectionRedirects\(\)/);
  });

  it('have the forwarded address in the database: the migration and the first data use the same one', () => {
    const migration = read('../../saraappbackend/prisma/migrations/20261230120000_bridal_collection_2027/migration.sql');
    const seed = read('../../saraappbackend/prisma/seed.ts');
    for (const { source, destination } of movedCollectionRedirects()) {
      const [from, to] = [source, destination].map((path) => path.replace('/collections/', ''));
      assert.ok(migration.includes(`"slug" = '${to}'`) && migration.includes(`"slug" = '${from}'`), from);
      assert.ok(!seed.includes(`'${from}'`) && seed.includes(`'${to}'`), to);
    }
  });

  it('ask for a photo as wide as the card: the whole screen on a phone', () => {
    const card = read('../src/components/cards/index.tsx').split('export function CollectionCard')[1].split('\nexport ')[0];
    assert.match(card, /sizes="[^"]*\(min-width:640px\) 50vw, 100vw"/);
    assert.match(card, /imageAlt=\{`\$\{collection\.name\} jewellery collection`\}/);
  });
});
