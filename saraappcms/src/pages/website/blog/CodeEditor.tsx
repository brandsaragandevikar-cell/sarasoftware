import { useEffect, useRef, useState } from 'react';
import { css } from '@codemirror/lang-css';
import { html } from '@codemirror/lang-html';
import { HighlightStyle, syntaxHighlighting } from '@codemirror/language';
import { tags } from '@lezer/highlight';
import { basicSetup, EditorView } from 'codemirror';
import { ImagePlus, Loader2 } from 'lucide-react';
import { escapeHtml } from './article';
import { askPhotoText, PHOTO_TYPES, uploadPhoto } from './photos';
import './editors.css';

/** Colours of the CMS theme, light and dark */
const COLOURS = syntaxHighlighting(
  HighlightStyle.define([
    { tag: [tags.tagName, tags.keyword, tags.definitionKeyword], color: 'var(--sara-info-400)' },
    { tag: [tags.attributeName, tags.propertyName, tags.className], color: 'var(--sara-warning-400)' },
    { tag: [tags.string, tags.attributeValue, tags.color, tags.number, tags.unit], color: 'var(--sara-success-400)' },
    { tag: [tags.comment, tags.angleBracket, tags.punctuation], color: 'var(--sara-ink-500)' },
    { tag: tags.invalid, color: 'var(--sara-danger-400)' },
  ]),
);

interface Props {
  /** The texts at the start; a later change needs a new `key` */
  html: string;
  css: string;
  onHtml: (html: string) => void;
  onCss: (css: string) => void;
}

/** Own HTML and CSS of one article. */
export default function CodeEditor({ html: startHtml, css: startCss, onHtml, onCss }: Props) {
  const htmlBox = useRef<EditorView | null>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const addPhoto = async (file: File) => {
    const alt = (await askPhotoText('', 'Without text')) ?? '';
    setUploading(true);
    const photo = await uploadPhoto(file);
    setUploading(false);
    const view = htmlBox.current;
    if (!photo || !view) return;
    const size = photo.width && photo.height ? ` width="${photo.width}" height="${photo.height}"` : '';
    view.dispatch(view.state.replaceSelection(`<img src="${photo.url}" alt="${escapeHtml(alt)}"${size}>`));
    view.focus();
  };

  return (
    <div className="space-y-5">
      <div>
        <div className="mb-1.5 flex items-center justify-between gap-3">
          <span className="text-sm font-medium text-ink-400">HTML *</span>
          <button
            type="button"
            disabled={uploading}
            onClick={() => picker.current?.click()}
            className="flex items-center gap-2 rounded-lg border border-fg/10 bg-surface-2 px-3 py-1.5 text-[13px] text-heading hover:bg-surface-3 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Add photo
          </button>
          <input
            ref={picker}
            type="file"
            accept={PHOTO_TYPES}
            aria-label="Photo for the text"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = '';
              if (file) void addPhoto(file);
            }}
          />
        </div>
        <CodeBox name="HTML" language="html" start={startHtml} height="20rem" onChange={onHtml} view={htmlBox} />
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-ink-400">CSS</span>
        <CodeBox name="CSS" language="css" start={startCss} height="10rem" onChange={onCss} />
      </div>
      <p className="text-xs text-ink-500">
        The CSS works inside this article only, so it cannot change the rest of the website. Scripts, forms and frames are taken out when you save; the CMS then says what it left out.
      </p>
    </div>
  );
}

function CodeBox({ name, language, start, height, onChange, view }: {
  name: string;
  language: 'html' | 'css';
  start: string;
  height: string;
  onChange: (text: string) => void;
  view?: React.RefObject<EditorView | null>;
}) {
  const box = useRef<HTMLDivElement>(null);
  const first = useRef(start);
  const report = useRef(onChange);
  useEffect(() => {
    report.current = onChange;
  });

  useEffect(() => {
    const editor = new EditorView({
      parent: box.current!,
      doc: first.current,
      extensions: [
        basicSetup,
        language === 'html' ? html() : css(),
        COLOURS,
        EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': name }),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) report.current(update.state.doc.toString());
        }),
      ],
    });
    if (view) view.current = editor;
    return () => {
      // React may build the box twice while developing: the second one starts with the text of the first
      first.current = editor.state.doc.toString();
      if (view) view.current = null;
      editor.destroy();
    };
  }, [language, name, view]);

  return <div ref={box} style={{ '--code-height': height } as React.CSSProperties} className="article-code overflow-hidden rounded-xl border border-fg/10" />;
}
