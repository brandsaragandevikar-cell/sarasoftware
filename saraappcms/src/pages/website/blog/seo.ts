import { plainText, slugOf, type ArticleForm } from './article.ts';

const SHOP = 'SARA Gandevikar Jewellers';
/** Google shows about this many letters */
const TITLE_MAX = 60;
const DESCRIPTION_MAX = 160;

export interface SeoCheck {
  id: string;
  ok: boolean;
  text: string;
}

const normal = (text: string) => ` ${text.toLowerCase().normalize('NFKC').replace(/[^\p{L}\p{M}\p{N}]+/gu, ' ').trim()} `;
/** All words of `wanted` are in `text`, in any order */
const has = (text: string, wanted: string) => {
  const inside = normal(text);
  return normal(wanted).trim().split(' ').every((word) => inside.includes(` ${word} `));
};
const cut = (text: string, max: number) => (text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text);
const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Advice for a better place in Google. Nothing here stops the saving. */
export function seoChecks(form: ArticleForm): SeoCheck[] {
  const checks: SeoCheck[] = [];
  const check = (id: string, ok: boolean, good: string, better: string) => checks.push({ id, ok, text: ok ? good : better });
  const title = (form.seo_title || form.title).trim();
  const description = (form.seo_description || form.excerpt).trim();
  const words = form.focus_keyword.trim();
  const text = plainText(form.content);
  const length = text ? text.split(' ').length : 0;

  if (!words) check('words', false, '', 'Write the main search words: what would a customer type into Google?');
  check('title', title.length >= 25 && title.length <= TITLE_MAX, 'The title has a good length', title.length > TITLE_MAX ? `The title has ${title.length} letters; Google shows about ${TITLE_MAX}. A shorter Google title helps` : 'The title is short. 25 to 60 letters tell more');
  if (words) {
    check('title-words', has(title, words), 'The search words are in the title', 'Use the search words in the title');
    if (slugOf(words)) check('address', slugOf(words).split('-').every((w) => (form.slug || slugOf(form.title)).split('-').includes(w)), 'The search words are in the web address', 'The search words are not in the web address');
    check('start', has(text.split(' ').slice(0, 100).join(' '), words), 'The article starts with the search words', 'Use the search words in the first paragraph');
  }
  check('description', description.length >= 70 && description.length <= DESCRIPTION_MAX, 'The description has a good length', description ? `The description has ${description.length} letters; 70 to ${DESCRIPTION_MAX} are best` : 'Write a short description: Google shows it under the title');
  if (words) check('description-words', has(description, words), 'The search words are in the description', 'Use the search words in the description');
  check('length', length >= 300, `The article has ${length} words`, `The article has ${count(length, 'word', 'words')}. From about 300 words on it can answer a question well`);
  check('headings', (form.content.match(/<h[23]\b/gi) ?? []).length >= 2, 'Headings divide the text', 'Divide the text with two or more headings');
  const photos = form.content.match(/<img\b[^>]*>/gi) ?? [];
  const silent = photos.filter((img) => !/\salt="[^"]*\S[^"]*"/i.test(img)).length;
  if (photos.length) check('photos', silent === 0, 'Every photo has its text', `${count(silent, 'photo has', 'photos have')} no text. Google Images and blind visitors need it`);
  check('link', /<a\b[^>]*\shref="(?:\/(?!\/)|https?:\/\/(?:www\.)?saragandevikaronline\.com)/i.test(form.content), 'A link leads to another page of the website', 'Add a link to a page of the website, for example /collections');
  check('card', form.cover_image !== '', 'There is a card image', 'Add a card image: it is shown when someone shares the article');
  return checks;
}

/** The article as a result in Google */
export function googleResult(form: ArticleForm): { title: string; description: string; address: string } {
  const title = (form.seo_title || form.title).trim();
  return {
    title: cut(/sara\s+gandevikar/i.test(title) ? title : `${title} | ${SHOP}`, TITLE_MAX),
    description: cut((form.seo_description || form.excerpt).trim(), DESCRIPTION_MAX),
    address: `blog › ${form.slug || slugOf(form.title)}`,
  };
}
