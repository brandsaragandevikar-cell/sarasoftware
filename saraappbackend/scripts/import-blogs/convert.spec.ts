import { describe, expect, it } from 'vitest';
import { convert, plainTitle, postContent } from './convert.mjs';

const html = (text: string, options?: Parameters<typeof convert>[1]) => convert(text, options).html;

describe('old blog articles for the visual editor', () => {
  it('takes the article out of its page', () => {
    expect(postContent('<div class="post"><div class="post-content" x><div>a<div>b</div></div>c</div><div>comments</div></div>')).toBe('<div>a<div>b</div></div>c');
  });

  it('keeps text, bold words, lists and links, and drops the rest', () => {
    expect(html('<p class="x" style="color:red"><span>One <b>two</b><b> three</b>&nbsp;<font>four</font></span></p><p><br></p><script>x</script><ul><li>a<br><br></li><li><p>b</p></li></ul>')).toBe(
      '<p>One <strong>two three</strong> four</p><ul><li><p>a</p></li><li><p>b</p></li></ul>',
    );
    expect(html('<p>See <a href="https://x.example/a">this<b> page</b></a>.</p>')).toBe('<p>See <a href="https://x.example/a">this<strong> page</strong></a>.</p>');
  });

  it('makes normal text of long texts that were written as headings', () => {
    const long = 'We think jewellery is something you touch before you put it on, and it comes with emotions along with beauty for the family.';
    expect(html(`<h2><b>Introduction</b></h2><h3>${long}</h3><h3><p>Short</p></h3>`)).toBe(`<h2>Introduction</h2><p>${long}</p><p>Short</p>`);
  });

  it('starts headings at level 2 without gaps', () => {
    expect(html('<h1>A</h1><p>x</p><h3>B</h3><p>y</p><h4>C</h4><p>z</p>')).toBe('<h2>A</h2><p>x</p><h3>B</h3><p>y</p><h4>C</h4><p>z</p>');
  });

  it('drops a heading that repeats the title', () => {
    expect(html('<h1>✨<b>Gold &amp; care – 2025</b></h1><h3>One</h3><p>x</p>', { title: 'Gold & Care - 2025' })).toBe('<h2>One</h2><p>x</p>');
  });

  it('makes headings of bold lines above a text, but not of bold sentences and quotes', () => {
    expect(html('<p><b>What Is Silver?</b></p><p>A metal.</p><p><b>Contains</b></p><p><b>92.5% silver</b></p><p>More.</p><p><b>“Why black?”</b></p><p>So.</p><p><b>Note this:</b></p><ul><li>a</li><li>b</li></ul>')).toBe(
      '<h2>What Is Silver?</h2><p>A metal.</p><h2>Contains</h2><p><strong>92.5% silver</strong></p><p>More.</p><p><strong>“Why black?”</strong></p><p>So.</p><p><strong>Note this:</strong></p><ul><li><p>a</p></li><li><p>b</p></li></ul>',
    );
  });

  it('makes lists of lines with a bullet, and headings of lists with one short line', () => {
    expect(html('<p> ● One</p><p>●<b> Two</b>: x</p><p>End</p>')).toBe('<ul><li><p>One</p></li><li><p><strong>Two</strong>: x</p></li></ul><p>End</p>');
    expect(html('<h2>Why</h2><ol><li><p>Quality:</p></li></ol><p>Text</p>')).toBe('<h2>Why</h2><h3>Quality</h3><p>Text</p>');
  });

  it('takes photos out of the text and gives them the nearest heading as text', () => {
    const res = convert('<h1>T</h1><h2>Care<img src="https://x.example/a b.jpg"></h2><p>a<img src="data:image/png;base64,AA">b</p>', { title: 'T' });
    expect(res.html).toBe('<h2>Care</h2><img src="photo:0" alt="Care"><p>a</p><img src="photo:1" alt="Care"><p>b</p>');
    expect(res.photos).toEqual([{ src: 'https://x.example/a b.jpg', alt: 'Care' }, { src: 'data:image/png;base64,AA', alt: 'Care' }]);
  });

  it('changes links with the given rule, and keeps the words when there is no target', () => {
    const link = (href: string) => (href.includes('dead') ? null : '/collections');
    const res = convert('<p><a href="https://old/x">gold</a> <a href="https://old/dead">rings</a></p>', { link });
    expect(res.html).toBe('<p><a href="/collections">gold</a> rings</p>');
    expect(res.links).toEqual(['https://old/x', 'https://old/dead']);
  });

  it('keeps a quote', () => {
    expect(html('<blockquote><p>“देने वाले”</p></blockquote>')).toBe('<blockquote><p>“देने वाले”</p></blockquote>');
  });

  it('corrects texts by hand where the rules are not enough', () => {
    expect(html('<h3>3. Rings Rings are a must.</h3><p>x</p>', { replace: [['<h2>3. Rings Rings are a must.</h2>', '<h2>3. Rings</h2><p>Rings are a must.</p>']] })).toBe('<h2>3. Rings</h2><p>Rings are a must.</p><p>x</p>');
    expect(() => html('<p>x</p>', { replace: [['not there', '']] })).toThrow('not there');
  });

  it('joins lists that follow each other', () => {
    expect(html('<p>x</p><ul><li>One thing.</li></ul><ul><li>Two things.</li></ul>')).toBe('<p>x</p><ul><li><p>One thing.</p></li><li><p>Two things.</p></li></ul>');
  });

  it('makes a normal ending of a conclusion that was written as a quote', () => {
    const long = 'Before purchasing any jewellery, it is necessary to do a proper check of its purity, with the hallmark and with the bill. '.repeat(2).trim();
    expect(html(`<h3>One</h3><p>x</p><blockquote><p>Conclusion</p><p>${long}</p></blockquote>`)).toBe(`<h2>One</h2><p>x</p><h2>Conclusion</h2><p>${long}</p>`);
  });

  it('puts the conclusion on the level of the other headings, also when those were only bold lines', () => {
    expect(html('<p><b>Why</b></p><p>x</p><p>Conclusion</p><p>y</p>')).toBe('<h2>Why</h2><p>x</p><h2>Conclusion</h2><p>y</p>');
  });

  it('takes the bold off whole long paragraphs', () => {
    const long = 'The biggest trend right now is keeping it simple, with thin chains and small rings that go with everything you wear, every day.';
    expect(html(`<p><b>${long}</b></p>`)).toBe(`<p>${long}</p>`);
  });

  it('makes a list of lines that start with the same sign', () => {
    expect(html('<p>✨Originality</p><p>✨ Creativity</p><p>End</p><p>✨ Alone</p>')).toBe('<ul><li><p>Originality</p></li><li><p>Creativity</p></li></ul><p>End</p><p>✨ Alone</p>');
  });

  it('never skips a level of headings', () => {
    expect(html('<h4>A</h4><p>x</p><h2>B</h2><p>x</p><h4>C</h4><p>x</p><h3>D</h3><p>x</p>')).toBe('<h2>A</h2><p>x</p><h2>B</h2><p>x</p><h3>C</h3><p>x</p><h3>D</h3><p>x</p>');
  });

  it('takes headings from the corrections: another level, a normal paragraph, or nothing', () => {
    const levels = { 'our guests': 2, 'Not a heading': 0, 'The title again': null };
    expect(html('<h3>The title again</h3><p>Our guests</p><p>x</p><h2><b>Not a heading</b></h2><p>y</p>', { levels })).toBe('<h2>Our guests</h2><p>x</p><p>Not a heading</p><p>y</p>');
    expect(html('<h2>A</h2><p>x</p><h4>B</h4><p>x</p><h3>C</h3><p>x</p>', { flat: true, levels: { C: 3 } })).toBe('<h2>A</h2><p>x</p><h2>B</h2><p>x</p><h3>C</h3><p>x</p>');
    expect(() => html('<p>x</p>', { levels: { 'Not there': 2 } })).toThrow('Not there');
  });

  it('can take the numbers off, where numbered lists were used for the layout', () => {
    expect(html('<ol><li><p>Long text one.</p><p><b>Our Judges</b></p><p>They judged.</p></li></ol><ul><li>K</li><li>P</li></ul>', { noNumbers: true })).toBe('<p>Long text one.</p><h2>Our Judges</h2><p>They judged.</p><ul><li><p>K</p></li><li><p>P</p></li></ul>');
  });

  it('shows the short address when the words of a link are the address', () => {
    const link = (href: string) => href.split('?')[0];
    expect(html('<p><a href="https://x.example/r?igsh=1">https://x.example/r?igsh=1</a></p>', { link })).toBe('<p><a href="https://x.example/r">https://x.example/r</a></p>');
  });

  it('takes the name of the shop off a title', () => {
    expect(plainTitle('Silver: Care Guide | SARA Gandevikar')).toBe('Silver: Care Guide');
    expect(plainTitle('The Enduring Legacy of Sara Gandevikar')).toBe('The Enduring Legacy of Sara Gandevikar');
  });
});
