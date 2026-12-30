import { rm } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { api, expect, post, signIn, test } from './support/app';

test.describe.configure({ mode: 'parallel' });

const PUBLIC = 'http://127.0.0.1:3100/api/website';
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

const box = (page: Page, label: string) => page.getByRole('form', { name: 'Article' }).getByLabel(label, { exact: true });
const text = (page: Page) => page.getByRole('textbox', { name: 'Text of the article' });
const save = (page: Page) => page.getByRole('button', { name: 'Save', exact: true }).click();
const done = (page: Page, message: string | RegExp) => expect(page.getByText(message).first()).toBeVisible();
const rowOf = (page: Page, name: string) => page.getByRole('table', { name: 'Articles' }).getByRole('row').filter({ hasText: name });
/** What a visitor of the website gets */
const visitor = async (page: Page, slug: string) => {
  const res = await page.request.get(`${PUBLIC}/blog/${slug}`);
  return { status: res.status(), article: res.ok() ? (await res.json()).data : null };
};
/** A new article starts with HTML & CSS */
const newArticle = async (page: Page) => {
  await signIn(page, 'admin');
  await page.goto('/website/blog/new');
  await expect(page.getByRole('textbox', { name: 'HTML', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'HTML & CSS' })).toHaveAttribute('aria-pressed', 'true');
};
/** Without text there is no question */
const toVisualEditor = async (page: Page) => {
  await page.getByRole('button', { name: 'Visual editor' }).click();
  await expect(text(page)).toBeVisible();
};
/** The code box: CodeMirror */
const code = async (page: Page, name: 'HTML' | 'CSS', value: string) => {
  await page.getByRole('textbox', { name, exact: true }).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText(value);
};

test('an article is written, previewed, published, changed, hidden and deleted', async ({ page }) => {
  await signIn(page, 'admin');
  await page.goto('/website');
  await expect(page.getByRole('button', { name: /^(Pages|Blog|Gallery)$/ })).toHaveText(['Pages', 'Blog', 'Gallery']);
  await page.getByRole('button', { name: 'Blog', exact: true }).click();
  await page.getByRole('link', { name: 'Add Article' }).click();
  await save(page);
  await expect(page.getByRole('alert')).toHaveText(['Please fill in the title', 'Please write the text of the article']);
  await expect(box(page, 'Title *')).toBeFocused();

  await box(page, 'Title *').fill('E2E Gold & Silver care');
  await expect(box(page, 'Web address')).toHaveValue('e2e-gold-and-silver-care');
  await box(page, 'Short description').fill('How to keep jewellery bright.');
  await box(page, 'Tags, with commas').fill('gold, Care ,gold');

  await toVisualEditor(page);
  await text(page).click();
  await page.getByLabel('Style').selectOption({ label: 'Heading' });
  await page.keyboard.type('Every day');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Use a ');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type('soft');
  await page.getByRole('button', { name: 'Bold' }).click();
  await page.keyboard.type(' cloth. ');
  await page.getByRole('button', { name: 'Link', exact: true }).click();
  await page.getByLabel('Web address', { exact: true }).last().fill('/collections');
  await page.getByRole('button', { name: 'Save link' }).click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Bullet list' }).click();
  await page.keyboard.type('Water');

  await page.getByRole('button', { name: 'Preview' }).click();
  const preview = page.frameLocator('iframe[title="Preview of the article"]');
  await expect(preview.getByRole('heading', { level: 1 })).toHaveText('E2E Gold & Silver care');
  await expect(preview.getByRole('listitem')).toHaveText('Water');
  await page.getByRole('button', { name: 'Phone' }).click();
  await expect(page.getByTitle('Preview of the article')).toHaveCSS('width', '390px');
  await page.getByRole('button', { name: 'Close' }).click();

  await save(page);
  await done(page, 'The draft is saved');
  await expect(page).toHaveURL(/\/website\/blog\/(?!new)[\w-]+$/);
  await expect(page.getByText('Not saved yet')).toHaveCount(0);
  await expect(box(page, 'Tags, with commas')).toHaveValue('gold, Care');
  expect((await visitor(page, 'e2e-gold-and-silver-care')).status).toBe(404);

  await box(page, 'State').selectOption('ACTIVE');
  await save(page);
  await done(page, 'Saved. The website shows it in a moment');
  const { article } = await visitor(page, 'e2e-gold-and-silver-care');
  expect(article.content).toMatch(/<h2>Every day<\/h2><p>Use a <strong>soft<\/strong> cloth\. <a [^>]*href="\/collections"[^>]*>\/collections<\/a><\/p><ul><li><p>Water<\/p><\/li><\/ul>/);
  expect(article.tags).toEqual(['gold', 'Care']);
  await expect(box(page, 'Date')).toHaveValue(/^\d{4}-\d\d-\d\d$/);

  // A new address: the earlier one goes on working
  await box(page, 'Web address').fill('E2E Care Tips');
  await box(page, 'Short description').click();
  await expect(box(page, 'Web address')).toHaveValue('e2e-care-tips');
  await expect(page.getByText('The earlier address goes on working')).toBeVisible();
  await save(page);
  await expect.poll(async () => (await visitor(page, 'e2e-care-tips')).status).toBe(200);

  await page.getByRole('link', { name: 'All articles' }).click();
  await expect(page).toHaveURL(/tab=blog/);
  const row = rowOf(page, 'E2E Gold & Silver care');
  await expect(row).toContainText('Live');
  await row.getByRole('button', { name: /^Hide/ }).click();
  await expect(row).toContainText('Hidden');
  expect((await visitor(page, 'e2e-care-tips')).status).toBe(404);

  await row.getByRole('button', { name: /^Delete/ }).click();
  await page.getByRole('dialog', { name: 'Delete this article?' }).getByRole('button', { name: 'Delete' }).click();
  await expect(row).toHaveCount(0);
});

test('own HTML and CSS are cleaned, and the CMS says what it left out', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E own design');
  await code(page, 'HTML', '<section class="box" onclick="steal()"><h2>Own design</h2><p>Text</p></section><script>alert(1)</script>');
  await code(page, 'CSS', '.box { color: red; ');
  await save(page);
  await expect(page.getByRole('alert')).toContainText('The CSS has a mistake in line 1');
  await code(page, 'CSS', '.box { color: red; }');
  await expect(page.getByRole('alert')).toHaveCount(0);
  await box(page, 'State').selectOption('ACTIVE');
  await save(page);
  await expect(page.getByText('Left out, because it is not safe')).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'HTML', exact: true })).not.toContainText('alert(1)');
  const { article } = await visitor(page, 'e2e-own-design');
  expect(article.content).toBe('<section class="box"><h2>Own design</h2><p>Text</p></section>');
  expect(article.content_css).toContain(`.${article.content_scope} .box`);

  // To the visual editor only after a question
  await page.getByRole('button', { name: 'Visual editor' }).click();
  const question = page.getByRole('dialog', { name: 'Change to the visual editor?' });
  await question.getByRole('button', { name: 'Cancel' }).click();
  await expect(page.getByRole('button', { name: 'HTML & CSS' })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('button', { name: 'Visual editor' }).click();
  await question.getByRole('button', { name: 'Change' }).click();
  await expect(text(page).getByRole('heading')).toHaveText('Own design');
  await save(page);
  await expect.poll(async () => (await visitor(page, 'e2e-own-design')).article?.content).toBe('<h2>Own design</h2><p>Text</p>');
});

test('text pasted from Word keeps its headings and lists', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E Word');
  await toVisualEditor(page);
  await text(page).click();
  await text(page).evaluate((node) => {
    const data = new DataTransfer();
    data.setData('text/html', `<h1>Care<o:p></o:p></h1><p class=MsoNormal style="color:red"><b>Gold</b> is soft.</p>
      <p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;</span></span>Water</p>
      <p class=MsoListParagraph style='mso-list:l0 level1 lfo1'><span style='mso-list:Ignore'>·<span>&nbsp;</span></span>Cloth</p><img src="file:///C:/photo.png">`);
    node.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await done(page, 'One photo was left out. Please add photos with the photo button.');
  await save(page);
  await done(page, 'The draft is saved');
  const { data } = await api(page, `/admin/website/blog/${page.url().split('/').pop()}`);
  expect(data.content).toBe('<h2>Care</h2><p><strong>Gold</strong> is soft.</p><ul><li><p>Water</p></li><li><p>Cloth</p></li></ul>');
});

test('photos are uploaded and saved without the name of the server', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E photos');
  await toVisualEditor(page);
  await text(page).click();
  await page.keyboard.type('Before');
  await page.getByLabel('Photo for the text').setInputFiles({ name: 'bowl.png', mimeType: 'image/png', buffer: PNG });
  await page.getByLabel('Photo text').fill('A silver bowl');
  await page.getByRole('button', { name: 'Save text' }).click();
  await expect(text(page).getByRole('img', { name: 'A silver bowl' })).toBeVisible();
  await page.getByRole('group', { name: 'Card image' }).locator('input[type=file]').setInputFiles({ name: 'card.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByText('This photo is only 1 × 1')).toBeVisible();
  await save(page);
  await done(page, 'The draft is saved');
  const { data } = await api(page, `/admin/website/blog/${page.url().split('/').pop()}`);
  const inside = /src="(\/uploads\/website\/[\w.-]+)"/.exec(data.content)?.[1];
  try {
    expect(data.content).toContain('alt="A silver bowl"');
    expect(inside).toBeTruthy();
    expect(data.cover_image).toMatch(/^\/uploads\/website\//);
  } finally {
    for (const url of [inside, data.cover_image]) if (url) await rm(`../saraappbackend/public${url}`, { force: true });
  }
});

test('categories are added, chosen, renamed and deleted', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E with category');
  await toVisualEditor(page);
  await text(page).click();
  await page.keyboard.type('Text');
  await page.getByRole('button', { name: 'Add or change categories' }).click();
  const dialog = page.getByRole('dialog', { name: 'Blog categories' });
  await dialog.getByRole('button', { name: 'Add category' }).click();
  await dialog.getByRole('button', { name: 'Save category' }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Please fill in the name');
  await dialog.getByLabel('Name *').fill('E2E Festivals');
  await dialog.getByRole('button', { name: 'Save category' }).click();
  await expect(dialog.getByRole('listitem').filter({ hasText: 'E2E Festivals' })).toContainText('/blog/category/e2e-festivals');
  await dialog.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('checkbox', { name: 'E2E Festivals' }).check();
  await box(page, 'State').selectOption('ACTIVE');
  await save(page);
  await done(page, 'Saved. The website shows it in a moment');
  expect((await visitor(page, 'e2e-with-category')).article.categories).toMatchObject([{ slug: 'e2e-festivals' }]);

  await page.getByRole('link', { name: 'All articles' }).click();
  await expect(rowOf(page, 'E2E with category')).toContainText('E2E Festivals');
  await page.getByRole('button', { name: 'Categories', exact: true }).first().click();
  await dialog.getByRole('button', { name: 'Edit E2E Festivals' }).click();
  await dialog.getByLabel('Name *').fill('E2E Feasts');
  await dialog.getByRole('button', { name: 'Save category' }).click();
  await dialog.getByRole('button', { name: 'Delete E2E Feasts' }).click();
  const question = page.getByRole('dialog', { name: 'Delete this category?' });
  await expect(question).toContainText('Its article stays');
  await question.getByRole('button', { name: 'Delete' }).click();
  await expect(dialog.getByRole('listitem').filter({ hasText: 'E2E Feasts' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Close' }).click();
  await expect(rowOf(page, 'E2E with category')).not.toContainText('E2E F');
});

test('leaving with unsaved text asks first', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E leaving');
  await page.getByRole('link', { name: 'Products' }).click();
  const question = page.getByRole('dialog', { name: 'Leave without saving?' });
  await question.getByRole('button', { name: 'Stay' }).click();
  await expect(box(page, 'Title *')).toHaveValue('E2E leaving');
  await page.getByRole('button', { name: 'Cancel' }).click();
  await question.getByRole('button', { name: 'Leave' }).click();
  await expect(page).toHaveURL(/tab=blog/);
  // The person said no to the text, so it is not offered again
  await page.getByRole('link', { name: 'Add Article' }).click();
  await expect(page.getByRole('textbox', { name: 'HTML', exact: true })).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(box(page, 'Title *')).toHaveValue('');
  // Only another editor was chosen: nothing to lose, so no question
  await toVisualEditor(page);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/tab=blog/);
});

test('text that was not saved is offered again after the window was closed', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E power cut');
  await toVisualEditor(page);
  await text(page).click();
  await page.keyboard.type('Many words');
  await page.reload();
  const question = page.getByRole('dialog', { name: 'Unsaved text found' });
  await expect(question).toContainText('E2E power cut');
  await question.getByRole('button', { name: 'Use this text' }).click();
  await expect(box(page, 'Title *')).toHaveValue('E2E power cut');
  await expect(box(page, 'Web address')).toHaveValue('e2e-power-cut');
  await expect(text(page)).toHaveText('Many words');
  await expect(page.getByText('Not saved yet')).toBeVisible();
  await save(page);
  await done(page, 'The draft is saved');
  await page.reload();
  await expect(text(page)).toHaveText('Many words');
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('a login that ends while writing asks for the password and then saves', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('E2E long day');
  await toVisualEditor(page);
  await text(page).click();
  await page.keyboard.type('Written for more than an hour');
  let ended = true;
  await page.route('**/api/admin/website/blog', (route) =>
    ended && route.request().method() === 'POST'
      ? route.fulfill({ status: 401, headers: { 'access-control-allow-origin': '*' }, json: { message: 'Unauthorized' } })
      : route.fallback());
  await save(page);
  const login = page.getByRole('dialog', { name: 'Please sign in again' });
  await login.getByLabel('Password', { exact: true }).fill('not the password');
  await login.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(login.getByRole('alert')).toBeVisible();
  await login.getByLabel('Password', { exact: true }).fill(process.env.E2E_PASSWORD!);
  ended = false;
  await login.getByRole('button', { name: 'Sign in', exact: true }).click();
  await done(page, 'The draft is saved');
  await expect(login).toHaveCount(0);
  await expect(text(page)).toHaveText('Written for more than an hour');
});

test('a Gujarati title needs an address in English letters, a planned article waits for its day', async ({ page }) => {
  await newArticle(page);
  await box(page, 'Title *').fill('સોનાની સંભાળ');
  await toVisualEditor(page);
  await text(page).click();
  await page.keyboard.insertText('સોનું નરમ છે.');
  await save(page);
  await expect(page.getByRole('alert')).toHaveText('Please write a web address in English letters, for example gold-care-tips');
  await box(page, 'Web address').fill('e2e-sona');
  await box(page, 'State').selectOption('ACTIVE');
  await box(page, 'Date').fill('2099-01-05');
  await expect(page.getByText('Visitors see it from 5 January 2099 on')).toBeVisible();
  await save(page);
  await done(page, 'Saved. Starts 5 Jan');
  expect((await visitor(page, 'e2e-sona')).status).toBe(404);
  // Another article cannot take this address
  await page.goto('/website/blog/new');
  await box(page, 'Title *').fill('E2E sona');
  await code(page, 'HTML', '<p>Text</p>');
  await save(page);
  await expect(page.getByRole('alert')).toHaveText('Another article has this web address');
});

test('a plain article from before opens in the visual editor, the check for Google advises', async ({ page }) => {
  await signIn(page, 'admin');
  await post(page, '/admin/website/blog', { title: 'E2E plain', content: 'First\n\n## Care\n- a\n- b', status: 'DRAFT' });
  await page.goto('/website?tab=blog');
  await rowOf(page, 'E2E plain').getByRole('link', { name: 'E2E plain', exact: true }).click();
  await expect(text(page).getByRole('heading')).toHaveText('Care');
  await expect(text(page).getByRole('listitem')).toHaveText(['a', 'b']);
  await expect(page.getByText('Not saved yet')).toHaveCount(0);
  const checks = page.getByRole('list', { name: 'Check for Google' });
  await expect(checks).toContainText('Write the main search words');
  await box(page, 'Main search words').fill('plain');
  await expect(checks).toContainText('The search words are in the title');
});

test('staff without the right do not get to the articles', async ({ page }) => {
  await signIn(page, 'sales');
  await page.goto('/website/blog/new');
  await expect(page).toHaveURL(/\/$/);
});

test('several articles get the same state and date', async ({ page }) => {
  await signIn(page, 'admin');
  const names = ['E2E Together 1', 'E2E Together 2', 'E2E Together 3'];
  for (const title of names) await post(page, '/admin/website/blog', { title, content: '<p>Text</p>', content_format: 'RICH', status: 'DRAFT', published_at: '2026-03-01' });
  await page.goto('/website?tab=blog');
  await page.getByLabel('Search in Articles').fill('E2E Together');
  const change = async (state: string | null, day: string | null) => {
    for (const name of names.slice(0, 2)) await rowOf(page, name).getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Edit (2)' }).click();
    const box = page.getByRole('dialog', { name: 'Change 2 articles' });
    if (state) await box.getByLabel('State').selectOption(state);
    if (day) await box.getByLabel('Date').fill(day);
    await box.getByRole('button', { name: 'Change 2 articles' }).click();
    return box;
  };

  const empty = await change(null, null);
  await expect(empty.getByRole('alert')).toHaveText('Please choose a state or a date');
  await empty.getByRole('button', { name: 'Cancel' }).click();

  // Only the state: each keeps its date
  await change('ACTIVE', null);
  await done(page, '2 articles changed');
  await expect(rowOf(page, names[0])).toContainText('Live');
  await expect(rowOf(page, names[1])).toContainText('Live');
  await expect(rowOf(page, names[2])).toContainText('Draft');
  expect((await visitor(page, 'e2e-together-1')).article.published_at).toBe('2026-02-28T18:30:00.000Z');

  // Only the date: they stay active and start on that day
  await change(null, '2099-01-05');
  await expect(rowOf(page, names[1])).toContainText('Starts 5 Jan');
  expect((await visitor(page, 'e2e-together-2')).status).toBe(404);

  // Both
  await change('INACTIVE', '2026-05-01');
  await expect(rowOf(page, names[0])).toContainText('Hidden');
  await expect(rowOf(page, names[2])).toContainText('Draft');
});
