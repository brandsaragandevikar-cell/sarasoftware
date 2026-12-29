import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { articleSchema, bodyOf, formOf, linesOf, linkFrom, sameForm, shownSize, slugOf, stateOf, textToHtml, toEditor, toServer } from '../src/pages/website/blog/article.ts';
import { dropCopy, readCopy, saveCopy } from '../src/pages/website/blog/backup.ts';
import { cleanPaste } from '../src/pages/website/blog/paste.ts';
import { previewPage } from '../src/pages/website/blog/previewPage.ts';
import { googleResult, seoChecks } from '../src/pages/website/blog/seo.ts';

const NEW = formOf(null);
const row = {
  id: 'a1', title: 'Gold care', slug: 'gold-care', excerpt: null, cover_image: '/uploads/website/a.webp', banner_image: null, status: 'ACTIVE',
  published_at: '2027-01-04T18:30:00.000Z', tags: ['gold', 'care'], author: null, updated_at: '2026-12-29T00:00:00Z', categories: [{ id: 'c1', name: 'Care', slug: 'care' }],
  content: '<p>Text</p>', content_format: 'RICH' as const, content_css: null, seo_title: null, seo_description: null, focus_keyword: null,
};

describe('state of an article', () => {
  const now = Date.parse('2027-01-04T18:29:00Z'); // 4 January, 11:59 pm in India
  it('says when a planned article starts', () => {
    assert.deepEqual(stateOf({ status: 'ACTIVE', published_at: '2027-01-04T18:30:00.000Z' }, now), { state: 'Planned', text: 'Starts 5 Jan' });
    assert.deepEqual(stateOf({ status: 'ACTIVE', published_at: '2027-01-04T18:30:00.000Z' }, now + 60_000), { state: 'Live', text: 'Live' });
  });
  it('knows drafts and hidden articles, whatever their date', () => {
    assert.equal(stateOf({ status: 'DRAFT', published_at: '2026-01-01T00:00:00Z' }, now).state, 'Draft');
    assert.equal(stateOf({ status: 'INACTIVE', published_at: null }, now).state, 'Hidden');
  });
});

describe('the form of an article', () => {
  it('shows the day in India and goes back to the server unchanged', () => {
    const form = formOf(row);
    assert.equal(form.published_at, '2027-01-05');
    assert.equal(form.tags, 'gold, care');
    assert.deepEqual(form.category_ids, ['c1']);
    assert.deepEqual(bodyOf(articleSchema.parse(form)), {
      title: 'Gold care', slug: 'gold-care', excerpt: '', cover_image: '/uploads/website/a.webp', banner_image: '', status: 'ACTIVE', published_at: '2027-01-05', tags: ['gold', 'care'],
      author: '', category_ids: ['c1'], content: '<p>Text</p>', content_format: 'RICH', content_css: '', seo_title: '', seo_description: '', focus_keyword: '',
    });
  });

  it('starts empty, as a draft in the visual editor', () => {
    assert.equal(NEW.status, 'DRAFT');
    assert.equal(NEW.content_format, 'RICH');
    assert.equal(NEW.published_at, '');
  });

  it('opens an old plain article in the visual editor', () => {
    const form = formOf({ ...row, content_format: 'TEXT', content: 'One\ntwo\n\n## Care <b>\n- a\n* b\n\nEnd' });
    assert.equal(form.content_format, 'RICH');
    assert.equal(form.content, '<p>One two</p><h2>Care &lt;b&gt;</h2><ul><li><p>a</p></li><li><p>b</p></li></ul><p>End</p>');
  });

  it('takes tags as people write them', () => {
    assert.deepEqual(bodyOf(articleSchema.parse({ ...formOf(row), tags: ' gold,, Gold , bridal look ,' })).tags, ['gold', 'bridal look']);
  });

  it('says what is missing', () => {
    const problems = (change: object) => articleSchema.safeParse({ ...formOf(row), ...change }).error?.issues.map((i) => `${i.path[0]}: ${i.message}`);
    assert.deepEqual(problems({ title: '  ' }), ['title: Please fill in the title']);
    assert.deepEqual(problems({ content: '<p></p><p>&nbsp;</p>' }), ['content: Please write the text of the article']);
    assert.equal(problems({ content: '<img src="/uploads/website/a.webp">' }), undefined);
    assert.match(problems({ slug: 'Gold Care' })![0], /^slug: Only small letters/);
    assert.match(problems({ excerpt: 'x'.repeat(501) })![0], /^excerpt: /);
  });

  it('knows whether something was changed', () => {
    assert.equal(sameForm(formOf(row), { ...formOf(row) }), true);
    assert.equal(sameForm(formOf(row), { ...formOf(row), category_ids: ['c1', 'c2'] }), false);
    assert.equal(sameForm(formOf(row), { ...formOf(row), excerpt: 'x' }), false);
  });

  it('makes the address from the title', () => {
    assert.equal(slugOf('Gold & Silver: 5 Tips!'), 'gold-and-silver-5-tips');
    assert.equal(slugOf('સોનાની સંભાળ'), '');
    assert.equal(slugOf(`${'word '.repeat(40)}`).length <= 100, true);
    assert.doesNotMatch(slugOf('a'.repeat(99) + ' b'), /-$/);
  });
});

describe('text and links', () => {
  it('turns plain text into HTML as the website shows it', () => {
    assert.equal(textToHtml('# A\nb\n\nc & d'), '<h2>A</h2><p>b</p><p>c &amp; d</p>');
    assert.equal(textToHtml(''), '');
  });

  it('shows photos from the server, and saves them without its name', () => {
    const saved = '<p>x</p><img src="/uploads/website/a.webp" alt="">';
    const shown = toEditor(saved, 'https://api.example');
    assert.equal(shown, '<p>x</p><img src="https://api.example/uploads/website/a.webp" alt="">');
    assert.equal(toServer(shown, 'https://api.example'), saved);
    // The editor keeps an empty line at the end to write on
    assert.equal(toServer('<ul><li><p>x</p></li></ul><p></p><p></p>', 'https://api.example'), '<ul><li><p>x</p></li></ul>');
  });

  it('puts every block on its own line for the code box', () => {
    assert.equal(linesOf('<h2>A</h2><p>b <b>c</b></p><ul><li><p>d</p></li></ul><hr>'), '<h2>A</h2>\n<p>b <b>c</b></p>\n<ul>\n<li><p>d</p></li>\n</ul>\n<hr>');
  });

  it('completes a link', () => {
    assert.equal(linkFrom('www.bis.gov.in/hallmark'), 'https://www.bis.gov.in/hallmark');
    assert.equal(linkFrom(' https://a.example/x '), 'https://a.example/x');
    assert.equal(linkFrom('/collections'), '/collections');
    assert.equal(linkFrom('#care'), '#care');
    assert.equal(linkFrom('info@shop.example'), 'mailto:info@shop.example');
    assert.equal(linkFrom('tel:+912652437743'), 'tel:+912652437743');
    assert.equal(linkFrom('collections'), null);
    assert.equal(linkFrom('javascript:alert(1)'), null);
  });
});

describe('pasting', () => {
  it('makes lists of the lists of Word', () => {
    const word = `<!--[if gte mso 9]><xml><o:x>1</o:x></xml><![endif]--><style>p{x:y}</style><h1>Care<o:p></o:p></h1>
<p class=MsoListParagraphCxSpFirst style='text-indent:-.25in;mso-list:l0 level1 lfo1'><![if !supportLists]><span style='font-family:Symbol'><span style='mso-list:Ignore'>·<span style='font:7.0pt "Times New Roman"'>&nbsp;&nbsp; </span></span></span><![endif]>Warm <b>water</b></p>
<p class=MsoListParagraphCxSpLast style='mso-list:l0 level1 lfo1'><![if !supportLists]><span style='mso-list:Ignore'>·<span>&nbsp;</span></span><![endif]>Cloth</p>
<p class=MsoNormal>Then:</p>
<p class=MsoListParagraph style='mso-list:l1 level1 lfo2'><span style='mso-list:Ignore'>1.<span>&nbsp;</span></span>Wash</p>`;
    const { html } = cleanPaste(word, 'https://api.example');
    assert.equal(html.replace(/\s*\n\s*/g, '').replace(/ (class|style)=('[^']*'|\S+?)(?=[ >])/g, ''), '<h2>Care</h2><ul><li>Warm <b>water</b></li><li>Cloth</li></ul><p>Then:</p><ol><li>Wash</li></ol>');
  });

  it('does not make everything bold that comes from Google Docs', () => {
    assert.equal(cleanPaste('<b style="font-weight:normal;" id="docs-internal-guid-1"><p>a</p></b>', '').html, '<span><p>a</p></span>');
  });

  it('keeps own photos only, and counts the others', () => {
    const res = cleanPaste('<img src="https://other.example/a.jpg"><img src="data:image/png;base64,AA"><img src="https://api.example/uploads/website/a.webp" alt="x"><h5>s</h5>', 'https://api.example');
    assert.deepEqual(res, { html: '<img src="https://api.example/uploads/website/a.webp" alt="x"><h4>s</h4>', photos: 2 });
  });
});

describe('safety copy', () => {
  const store = () => {
    const map = new Map<string, string>();
    return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), removeItem: (k: string) => void map.delete(k), map } as unknown as Storage & { map: Map<string, string> };
  };
  it('belongs to one person and one article', () => {
    const s = store();
    saveCopy('p1', 'a1', { ...NEW, title: 'Mine' }, 1000, s);
    assert.deepEqual(readCopy('p1', 'a1', s), { form: { ...NEW, title: 'Mine' }, savedAt: 1000 });
    assert.equal(readCopy('p2', 'a1', s), null);
    assert.equal(readCopy('p1', 'new', s), null);
    dropCopy('p1', 'a1', s);
    assert.equal(readCopy('p1', 'a1', s), null);
  });
  it('is only a help: a full or broken storage stops nothing', () => {
    const full = { ...store(), setItem: () => { throw new Error('full'); }, getItem: () => '{broken' } as unknown as Storage;
    assert.equal(saveCopy('p1', 'a1', NEW, 1, full), false);
    assert.equal(readCopy('p1', 'a1', full), null);
  });
  it('fills in boxes that were added later', () => {
    const s = store();
    s.setItem('sara-blog:p1:a1', JSON.stringify({ form: { title: 'Old copy' }, savedAt: 5 }));
    assert.deepEqual(readCopy('p1', 'a1', s)?.form, { ...NEW, title: 'Old copy' });
  });
});

describe('help for Google', () => {
  const good = {
    ...NEW, title: 'How to clean silver jewellery at home', slug: 'clean-silver-jewellery', focus_keyword: 'clean silver jewellery', cover_image: '/uploads/website/a.webp',
    excerpt: 'Five simple steps to clean silver jewellery at home with warm water and a soft cloth, without damage.',
    content: `<p>To clean silver jewellery you need warm water.</p><h2>One</h2><p>${'word '.repeat(320)}</p><h2>Two</h2><p><a href="/collections">See</a></p><img src="/uploads/website/a.webp" alt="Bowl">`,
  };
  const wrong = (change: object) => seoChecks({ ...good, ...change }).filter((c) => !c.ok).map((c) => c.id);

  it('finds nothing to improve in a good article', () => assert.deepEqual(wrong({}), []));

  it('names what can be better', () => {
    assert.deepEqual(wrong({ title: 'Short' }), ['title', 'title-words']);
    assert.deepEqual(wrong({ seo_title: 'Clean silver jewellery: everything that you always wanted to know' }), ['title']);
    assert.deepEqual(wrong({ slug: 'page-1' }), ['address']);
    assert.deepEqual(wrong({ excerpt: '' }), ['description', 'description-words']);
    assert.deepEqual(wrong({ content: '<p>Clean silver jewellery.</p>' }), ['length', 'headings', 'link']);
    assert.deepEqual(wrong({ content: good.content.replace(' alt="Bowl"', '') }), ['photos']);
    assert.deepEqual(wrong({ content: good.content.replace('To clean silver jewellery you', 'You') }), ['start']);
    assert.deepEqual(wrong({ cover_image: '' }), ['card']);
  });

  it('asks for the search words first', () => {
    const checks = seoChecks({ ...good, focus_keyword: '' });
    assert.equal(checks[0].id, 'words');
    assert.equal(checks[0].ok, false);
    assert.equal(checks.some((c) => ['title-words', 'address', 'start', 'description-words'].includes(c.id)), false);
  });

  it('works for Gujarati', () => {
    const checks = seoChecks({ ...good, focus_keyword: 'ચાંદીની સંભાળ', title: 'ઘરે ચાંદીની સંભાળ કેવી રીતે રાખવી' });
    assert.equal(checks.find((c) => c.id === 'title-words')?.ok, true);
    assert.equal(checks.some((c) => c.id === 'address'), false); // an address has English letters only
  });

  it('shows the result as Google does', () => {
    assert.deepEqual(googleResult({ ...good, seo_title: 'Silver care | SARA Gandevikar' }), { title: 'Silver care | SARA Gandevikar', description: good.excerpt, address: 'blog › clean-silver-jewellery' });
    assert.equal(googleResult({ ...NEW, title: 'Silver care', slug: '' }).title, 'Silver care | SARA Gandevikar Jewellers');
    assert.equal(googleResult({ ...NEW, title: 'Silver care', slug: '' }).address, 'blog › silver-care');
    assert.equal(googleResult({ ...good, title: `${'a'.repeat(80)}` }).title, `${'a'.repeat(59)}…`);
  });
});

describe('preview', () => {
  it('shows typed text as text', () => {
    const page = previewPage({ title: '<script>x</script>', date: '5 January 2027', author: 'A & B', categories: ['C'], banner: 'https://api.example/b.webp"x', html: '<p>ok</p>', css: '.s p{color:red}', scope: 's' });
    assert.match(page, /&lt;script&gt;x/);
    assert.doesNotMatch(page, /<script/);
    assert.match(page, /A &amp; B/);
    assert.match(page, /b\.webp&quot;x/);
    assert.match(page, /<div class="s"><p>ok<\/p><\/div>/);
  });
});

it('a photo in the text is never larger than the column or most of the screen', () => {
  assert.deepEqual(shownSize({ width: 1600, height: 1000 }), { width: 800, height: 500 });
  assert.deepEqual(shownSize({ width: 2000, height: 3500 }), { width: 320, height: 560 });
  assert.deepEqual(shownSize({ width: 500, height: 300 }), { width: 500, height: 300 });
  assert.deepEqual(shownSize({}), {});
});
