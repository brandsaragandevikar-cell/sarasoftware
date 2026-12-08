import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseContent } from '../src/lib/content/parse.ts';
import { buildInquiry, hashIp } from '../src/lib/forms/inquiry.ts';
import { buildCategoryTree, contentLinks } from '../src/components/layout/nav.ts';

describe('CMS page text', () => {
  it('splits paragraphs on blank lines and joins wrapped lines', () => {
    const blocks = parseContent('First line\ncontinues here.\n\nSecond paragraph.');
    assert.deepEqual(blocks, [{ paragraphs: ['First line continues here.', 'Second paragraph.'] }]);
  });

  it('turns "## " lines into headings and "- " lines into bullets', () => {
    const blocks = parseContent('Intro.\n\n## Our promise\nPurity you can verify.\n\n- BIS hallmark\n- Clear terms');
    assert.deepEqual(blocks, [
      { paragraphs: ['Intro.'] },
      { heading: 'Our promise', paragraphs: ['Purity you can verify.'], bullets: ['BIS hallmark', 'Clear terms'] },
    ]);
  });

  it('keeps markup as plain text (rendered by React, never as HTML)', () => {
    const blocks = parseContent('<script>alert(1)</script>');
    assert.equal(blocks[0].paragraphs[0], '<script>alert(1)</script>');
  });

  it('handles Windows line endings and empty input', () => {
    assert.deepEqual(parseContent('A\r\n\r\nB'), [{ paragraphs: ['A', 'B'] }]);
    assert.deepEqual(parseContent('   '), []);
  });
});

describe('website form → CMS inquiry', () => {
  it('maps an appointment: main fields in columns, the rest in details', () => {
    const payload = buildInquiry(
      'appointment',
      { name: ' Aarav ', phone: '9913387779', email: 'A@Example.com', branch: 'Alkapuri', preferredDate: '2026-12-20', preferredTime: '4:00 PM', purpose: 'Bridal jewellery', notes: '' },
      { ip: '1.2.3.4', sourcePage: 'https://site.example/stores/alkapuri?x=1' },
    );
    assert.equal(payload.type, 'appointment');
    assert.equal(payload.name, 'Aarav');
    assert.equal(payload.email, 'a@example.com');
    assert.equal(payload.branch_name, 'Alkapuri');
    assert.equal(payload.source_page, '/stores/alkapuri');
    assert.deepEqual(payload.details, { preferredDate: '2026-12-20', preferredTime: '4:00 PM', purpose: 'Bridal jewellery' });
    assert.equal(typeof payload.ip_hash, 'string');
    assert.notEqual(payload.ip_hash, '1.2.3.4');
    assert.equal('message' in payload, false);
  });

  it('uses the product link as the source page and the idea as the message', () => {
    const product = buildInquiry('product-inquiry', {
      name: 'Riya',
      phone: '9876543210',
      productName: 'Gold Ring',
      productSku: 'GR-1',
      productUrl: 'https://evil.example/product/gold-ring',
      message: 'Price?',
    });
    assert.equal(product.source_page, '/product/gold-ring');
    assert.equal(product.product_sku, 'GR-1');
    assert.equal(product.message, 'Price?');

    const custom = buildInquiry('custom-design', { name: 'K', phone: '9876543210', jewelleryType: 'Ring', idea: 'A peacock ring' });
    assert.equal(custom.message, 'A peacock ring');
    assert.deepEqual(custom.details, { jewelleryType: 'Ring' });
  });

  it('never stores the raw IP', () => {
    assert.equal(hashIp('unknown'), undefined);
    assert.match(hashIp('10.0.0.1') ?? '', /^[a-f0-9]{32}$/);
  });
});

describe('mega menu', () => {
  it('nests sub-categories under their parent', () => {
    const tree = buildCategoryTree([
      { id: '1', name: 'Rings', slug: 'rings' },
      { id: '2', name: 'Bangles', slug: 'bangles' },
      { id: '3', parentId: '1', name: 'Gold Rings', slug: 'gold-rings' },
      { id: '4', parentId: '1', name: 'Diamond Rings', slug: 'diamond-rings' },
      { id: '5', parentId: 'missing', name: 'Orphan', slug: 'orphan' },
    ]);
    assert.deepEqual(
      tree.map((c) => [c.slug, c.children?.map((x) => x.slug)]),
      [
        ['rings', ['gold-rings', 'diamond-rings']],
        ['bangles', undefined],
        ['orphan', undefined],
      ],
    );
  });

  it('shows Blog and Gallery links only when they have content', () => {
    assert.deepEqual(contentLinks({}), []);
    assert.deepEqual(contentLinks({ hasBlog: true, hasGallery: true }).map((l) => l.href), ['/blog', '/gallery']);
  });
});
