import { describe, expect, it } from 'vitest';
import { cleanArticle, scopeCss } from './blog-html';

const rich = (html: string) => cleanArticle({ format: 'RICH', html });
const own = (html: string, css = '') => cleanArticle({ format: 'HTML', html, css });
const css = (text: string) => cleanArticle({ format: 'HTML', html: '<p>x</p>', css: text });

describe('cleanArticle: HTML', () => {
  it('removes dangerous code and names it', () => {
    const res = own(
      '<p onclick="steal()">Hello</p><script>alert(1)</script><a href="javascript:alert(1)">go</a>' +
        '<form action="/x"><input name="a"><button>Send</button></form><iframe src="https://example.com"></iframe>',
    );
    expect(res.html).toBe('<p>Hello</p><a>go</a>Send');
    expect(res.removed).toEqual(['code (onclick)', 'a script', 'a link with code', 'a form', 'a frame or video']);
  });

  it.each([
    ['<img src=x onerror=alert(1)>', /onerror|<img/],
    ['<svg><script>alert(1)</script></svg>', /script|svg/],
    ['<a href="java&#115;cript:alert(1)">x</a>', /href/],
    ['<a href=" java\nscript:alert(1)">x</a>', /href/],
    ['<a href="data:text/html,<script>alert(1)</script>">x</a>', /href|<script/],
    ['<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>', /onerror|<img/],
    ['<meta http-equiv="refresh" content="0;url=https://evil.example">', /meta/],
    ['<base href="https://evil.example/">', /base/],
    ['<p style="background:url(https://evil.example/a.png)">x</p>', /evil/],
    ['<noscript><p title="</noscript><img src=x onerror=alert(1)>">', /onerror/],
    ['<template><img src=x onerror=alert(1)></template>', /onerror|<img/],
    ['<object data="x.swf"></object><embed src="x.swf">', /object|embed/],
  ])('lets nothing through: %s', (html, bad) => {
    expect(own(html).html).not.toMatch(bad);
    expect(rich(html).html).not.toMatch(bad);
  });

  it('keeps everything an article needs', () => {
    const html =
      '<h2>Care</h2><h3>Gold</h3><p><strong>Bold</strong> <em>i</em> <u>u</u> <a href="/collections">see</a></p>' +
      '<ul><li>one</li></ul><ol start="3"><li>two</li></ol><blockquote><p>quote</p></blockquote><hr />' +
      '<table><tbody><tr><th colspan="2" rowspan="1"><p>a</p></th></tr><tr><td><p>b</p></td><td><p>c</p></td></tr></tbody></table>' +
      '<img src="/uploads/website/ring-1a.webp" alt="Gold ring" width="800" height="600" />';
    expect(rich(html)).toEqual({ html, css: '', removed: [] });
    expect(own(html).html).toBe(html);
  });

  it('has one main heading on the page: h1 becomes h2', () => {
    expect(rich('<h1>Title</h1>').html).toBe('<h2>Title</h2>');
    expect(own('<h1 class="big">Title</h1>').html).toBe('<h2 class="big">Title</h2>');
  });

  it('drops the hidden code of Word without a message', () => {
    const word =
      '<!--[if gte mso 9]><xml>junk</xml><![endif]--><p class="MsoNormal" align="center" style="text-align:center;mso-margin-top-alt:auto;font-family:Arial">' +
      '<span lang="EN-US" style="color:red"><font face="Arial">Silver</font></span><o:p></o:p></p>';
    expect(rich(word)).toEqual({ html: '<p style="text-align:center">Silver</p>', css: '', removed: [] });
  });

  it('keeps own photos, without the name of the server, and removes photos of other websites', () => {
    const res = rich(
      '<img src="https://sara-backend.example/uploads/website/a-1.webp" alt="A" /><img src="https://other.example/b.jpg" alt="B" />' +
        '<img src="data:image/png;base64,AAAA" /><img src="https://other.example/uploads/website/../../x" />',
    );
    expect(res.html).toBe('<img src="/uploads/website/a-1.webp" alt="A" />');
    expect(res.removed).toEqual(['a photo from another website (other.example)', 'a photo inside the text (please upload it)']);
  });

  it('makes a link that opens a new window safe', () => {
    expect(rich('<a href="https://bis.gov.in" target="_blank">BIS</a>').html).toBe(
      '<a href="https://bis.gov.in" target="_blank" rel="noopener">BIS</a>',
    );
  });

  it('own HTML keeps class, id and safe styles; a pasted whole page gives its style to the CSS', () => {
    const res = own(
      '<!DOCTYPE html><html><head><title>Old</title><style>.a{color:red}</style></head><body><div class="a b" id="top" style="color:gold;position:fixed">x</div></body></html>',
      '.c{color:blue}',
    );
    expect(res.html).toBe('<div class="a b" id="top" style="color:gold">x</div>');
    expect(res.css).toBe('.c{color:blue}\n.a{color:red}');
    expect(res.removed).toEqual(['a fixed position (position: fixed)']);
  });

  it('cleaning a clean article changes nothing', () => {
    const first = own('<h1>A</h1><p style="color:red;background:url(//x.example/a)">b &amp; c &lt;d&gt;</p>', '.a{color:red}@import "x.css";');
    expect(cleanArticle({ format: 'HTML', ...first })).toEqual({ html: first.html, css: first.css, removed: [] });
  });
});

describe('cleanArticle: CSS', () => {
  it('removes what loads from elsewhere or leaves its place, and names it', () => {
    const res = css(
      '@import url("https://x.example/a.css"); @font-face{font-family:X;src:url(https://x.example/f.woff2)} ' +
        '.a{position:fixed;color:red} .b{background:url(https://x.example/a.png)} .c{background:url("/uploads/website/a-1.webp")}',
    );
    expect(res.css).not.toMatch(/import|font-face|fixed|x\.example/);
    expect(res.css).toContain('.a{color:red}');
    expect(res.css).toContain('url("/uploads/website/a-1.webp")');
    expect(res.removed).toEqual(['CSS from another file (@import)', 'an own font (@font-face)', 'a fixed position (position: fixed)', 'a CSS file or photo from another website']);
  });

  it.each([
    '.a{background:u\\72l(https://evil.example/a)}',
    '.a{background:URL( "https://evil.example/a" )}',
    '.a{background:image-set("https://evil.example/a" 1x)}',
    '.a{background:url(//evil.example/a)}',
    '.a{background:url(/**/https://evil.example/a)}',
    '.a{--x:url(https://evil.example/a);background:var(--x)}',
    '.a{width:expression(alert(1))}',
    '.a{behavior:url(x.htc)}',
    '.a{pos\\69tion:fixed}',
    '.a{position:FIXED !important}',
    '.a{position:sticky}',
  ])('is not fooled by %s', (text) => {
    const res = css(text);
    expect(res.css).not.toMatch(/evil|expression|behavior|fixed|sticky/i);
    expect(res.removed).toHaveLength(1);
  });

  it.each([
    ['backslashes', String.raw`.a{background:url("\\\\other.example/x.png")}`],
    ['mixed slashes', String.raw`.a{background:url("/\\other.example/x.png")}`],
    ['no slashes', '.a{background:url(http:other.example/x.png)}'],
    ['a hidden tab', String.raw`.a{background:url("/\9 /other.example/x.png")}`],
  ])('sees a photo of another website written with %s', (_, text) => {
    const res = css(text);
    expect(res.css).not.toContain('other.example');
    expect(res.removed).toEqual(['a CSS file or photo from another website']);
  });

  it('says where a mistake is', () => {
    expect(() => css('.a{color:red}\n.b{color:blue')).toThrow(/CSS.*line 2/);
  });
});

describe('scopeCss', () => {
  const s = (text: string) => scopeCss(text, '.blog-own-1');

  it('keeps every rule inside the article', () => {
    expect(s('h2, .a > b{color:red}')).toBe('.blog-own-1 h2, .blog-own-1 .a > b{color:red}');
    expect(s('body{color:red} html .x, :root{--a:1px}')).toBe('.blog-own-1{color:red} .blog-own-1 .x, .blog-own-1{--a:1px}');
    expect(s('html body.dark p{color:red}')).toBe('.blog-own-1.dark p{color:red}');
    expect(s('*{margin:0}')).toBe('.blog-own-1 *{margin:0}');
    expect(s('@media (max-width:600px){header{display:none}}')).toBe('@media (max-width:600px){.blog-own-1 header{display:none}}');
  });

  it('cannot reach what stands next to the article', () => {
    expect(s('body ~ footer, html + p, ~ .x{display:none}')).toBe(':not(*), :not(*), :not(*){display:none}');
    expect(s('.a ~ .b{color:red}')).toBe('.blog-own-1 .a ~ .b{color:red}');
  });

  it('does not split a selector at a comma inside brackets', () => {
    expect(s(':is(h2, h3) a{color:red}')).toBe('.blog-own-1 :is(h2, h3) a{color:red}');
  });

  it('gives animations an own name, so they cannot replace those of the website', () => {
    expect(s('@keyframes shimmer{from{opacity:0}to{opacity:1}} .a{animation:shimmer 1s infinite} .b{animation-name:shimmer}')).toBe(
      '@keyframes blog-own-1-shimmer{from{opacity:0}to{opacity:1}} .blog-own-1 .a{animation:blog-own-1-shimmer 1s infinite} .blog-own-1 .b{animation-name:blog-own-1-shimmer}',
    );
  });

  it('cannot close the style tag of the page', () => {
    expect(s('.a::after{content:"</style><script>alert(1)</script>"}')).not.toContain('</');
  });
});
