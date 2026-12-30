import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { policyLinks } from '../src/components/layout/nav.ts';
import { privacyPage } from '../src/config/policies.ts';
import { COOKIE_INFO } from '../src/lib/consent-cookie.ts';
import { sectionId } from '../src/lib/utils/format.ts';

const root = new URL('../', import.meta.url);
const section = privacyPage.body.findIndex((b) => b.heading === 'Cookies');

describe('information about cookies', () => {
  it('is a section of the privacy policy, and the links jump to it', () => {
    assert.ok(section > 0);
    assert.equal(COOKIE_INFO, `/privacy-policy#${sectionId('Cookies', section)}`);
  });
  it('names every cookie and every other company', () => {
    const { paragraphs, bullets = [] } = privacyPage.body[section];
    const text = [...paragraphs, ...bullets].join(' ');
    for (const name of ['Cookie Settings', 'sara_consent', '180 days', 'sara_customer_token', '30 days', 'Google Analytics', 'Google Maps', 'Razorpay', 'Cloudflare Turnstile', 'ishlist']) {
      assert.ok(text.includes(name), name);
    }
    assert.ok(text.split(' ').length < 220, 'short enough to read');
  });
  it('has no page of its own any more: the old address forwards, nothing links to it', () => {
    assert.ok(!existsSync(new URL('src/app/cookies/page.tsx', root)));
    assert.match(readFileSync(new URL('next.config.ts', root), 'utf8'), /source: '\/cookies', destination: COOKIE_INFO, permanent: true/);
    assert.deepEqual(policyLinks.map((l) => l.href), ['/terms', '/privacy-policy', '/exchange-policy']);
    const files = readdirSync(new URL('src/', root), { recursive: true, encoding: 'utf8' }).filter((f) => /\.tsx?$/.test(f));
    const old = files.filter((f) => /["'`]\/cookies["'`]|Cookie Policy/.test(readFileSync(new URL(`src/${f.replaceAll('\\', '/').replaceAll('[', '%5B').replaceAll(']', '%5D')}`, root), 'utf8')));
    assert.deepEqual(old, []);
  });
});
