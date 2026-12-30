import { useRef, useState, type ReactNode } from 'react';
import Image from '@tiptap/extension-image';
import { TableKit } from '@tiptap/extension-table';
import TextAlign from '@tiptap/extension-text-align';
import { EditorContent, useEditor, useEditorState, type Editor } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Captions, ImagePlus, Italic, Link2, Link2Off, List, ListOrdered, Loader2, Minus, Quote, Redo2,
  RemoveFormatting, Strikethrough, Table, Underline, Undo2, type LucideIcon,
} from 'lucide-react';
import { askText } from '../../../store/askStore';
import { BACKEND_ORIGIN } from '../../../utils/api';
import { notify } from '../../../utils/notify';
import { previewUrl } from '../websiteApi';
import { linkFrom, toEditor, toServer } from './article';
import { cleanPaste } from './paste';
import { askPhotoText, PHOTO_TYPES, uploadPhoto } from './photos';
import './editors.css';

/** Only what the server keeps in an article of the visual editor (blog-html.ts) */
const EXTENSIONS = [
  StarterKit.configure({
    heading: { levels: [2, 3, 4] },
    code: false,
    codeBlock: false,
    link: { openOnClick: false, defaultProtocol: 'https', HTMLAttributes: { target: null, rel: null } },
  }),
  Image,
  TableKit.configure({ table: { resizable: false } }),
  TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right'] }),
];

const photosIn = (data: DataTransfer | null) => [...(data?.files ?? [])].filter((file) => file.type.startsWith('image/'));

interface Props {
  /** The text at the start; a later change needs a new `key` */
  html: string;
  onChange: (html: string) => void;
  /** The text comes from the code boxes: tell at once what the visual editor kept of it */
  takeOver?: boolean;
}

/** Writing an article like in Word. */
export default function RichEditor({ html, onChange, takeOver = false }: Props) {
  const [uploading, setUploading] = useState(0);
  const latest = useRef<Editor | null>(null);
  const report = (editor: Editor) => onChange(editor.isEmpty ? '' : toServer(editor.getHTML(), BACKEND_ORIGIN));

  const addPhotos = async (files: File[], alt = '') => {
    for (const file of files) {
      setUploading((n) => n + 1);
      const photo = await uploadPhoto(file);
      setUploading((n) => n - 1);
      if (photo && latest.current && !latest.current.isDestroyed) {
        latest.current.chain().focus().setImage({ src: previewUrl(photo.url)!, alt, width: photo.width, height: photo.height }).run();
      }
    }
  };

  const editor = useEditor({
    extensions: EXTENSIONS,
    content: toEditor(html, BACKEND_ORIGIN),
    onCreate: ({ editor: created }) => {
      latest.current = created;
      if (takeOver) report(created);
    },
    onUpdate: ({ editor: changed }) => report(changed),
    editorProps: {
      attributes: { class: 'article-editor', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Text of the article' },
      transformPastedHTML: (pasted) => {
        const clean = cleanPaste(pasted, BACKEND_ORIGIN);
        if (clean.photos) notify.check(`${clean.photos === 1 ? 'One photo was' : `${clean.photos} photos were`} left out. Please add photos with the photo button.`);
        return clean.html;
      },
      handlePaste: (_view, event) => {
        const files = photosIn(event.clipboardData);
        // Word gives its text as a picture too
        if (!files.length || event.clipboardData?.types.includes('text/html')) return false;
        void addPhotos(files);
        return true;
      },
      handleDrop: (view, event, _slice, moved) => {
        const files = moved ? [] : photosIn(event.dataTransfer);
        if (!files.length) return false;
        const place = view.posAtCoords({ left: event.clientX, top: event.clientY });
        if (place) latest.current?.commands.setTextSelection(place.pos);
        void addPhotos(files);
        return true;
      },
    },
  });

  return (
    <div className="rounded-xl border border-fg/10 bg-canvas focus-within:border-info-500">
      <Toolbar editor={editor} uploading={uploading > 0} onPhoto={(file, alt) => void addPhotos([file], alt)} />
      <EditorContent editor={editor} />
    </div>
  );
}

const STYLES = { p: 'Text', 2: 'Heading', 3: 'Heading, smaller', 4: 'Heading, smallest' } as const;

function Toolbar({ editor, uploading, onPhoto }: { editor: Editor; uploading: boolean; onPhoto: (file: File, alt: string) => void }) {
  const picker = useRef<HTMLInputElement>(null);
  const is = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      style: String([2, 3, 4].find((level) => e.isActive('heading', { level })) ?? 'p'),
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bullets: e.isActive('bulletList'),
      numbers: e.isActive('orderedList'),
      quote: e.isActive('blockquote'),
      link: e.isActive('link'),
      photo: e.isActive('image'),
      table: e.isActive('table'),
      left: e.isActive({ textAlign: 'left' }),
      center: e.isActive({ textAlign: 'center' }),
      right: e.isActive({ textAlign: 'right' }),
      canUndo: e.can().undo(),
      canRedo: e.can().redo(),
    }),
  });
  const run = () => editor.chain().focus();

  const setStyle = (style: string) => {
    if (style === 'p') run().setParagraph().run();
    else run().setHeading({ level: Number(style) as 2 | 3 | 4 }).run();
  };

  const setLink = async () => {
    const typed = await askText({
      title: 'Link',
      text: 'A page of this website starts with a slash, for example /collections. Links to own pages help Google.',
      label: 'Web address',
      start: String(editor.getAttributes('link').href ?? ''),
      yes: 'Save link',
    });
    if (typed === null) return;
    const href = linkFrom(typed);
    if (typed === '') run().extendMarkRange('link').unsetLink().run();
    else if (!href) notify.check('This is not a web address. Examples: /collections or https://www.bis.gov.in');
    else if (editor.state.selection.empty && !is.link) run().insertContent({ type: 'text', text: typed, marks: [{ type: 'link', attrs: { href } }] }).run();
    else run().extendMarkRange('link').setLink({ href }).run();
  };

  const setPhotoText = async () => {
    const alt = await askPhotoText(String(editor.getAttributes('image').alt ?? ''));
    if (alt !== null) run().updateAttributes('image', { alt }).run();
  };

  return (
    <div
      role="toolbar"
      aria-label="Text tools"
      // The cursor stays in the text while a button is clicked
      onMouseDown={(e) => {
        if (!(e.target instanceof HTMLSelectElement)) e.preventDefault();
      }}
      className="sticky top-16 z-10 flex flex-wrap items-center gap-1 rounded-t-xl border-b border-fg/10 bg-surface-2 p-2"
    >
      <select aria-label="Style" value={is.style} onChange={(e) => setStyle(e.target.value)} className="h-8 rounded-md border border-fg/10 bg-canvas px-2 text-heading outline-none focus:border-info-500">
        {Object.entries(STYLES).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
      </select>
      <Gap />
      <Tool icon={Bold} name="Bold" on={is.bold} onClick={() => run().toggleBold().run()} />
      <Tool icon={Italic} name="Italic" on={is.italic} onClick={() => run().toggleItalic().run()} />
      <Tool icon={Underline} name="Underline" on={is.underline} onClick={() => run().toggleUnderline().run()} />
      <Tool icon={Strikethrough} name="Strike through" on={is.strike} onClick={() => run().toggleStrike().run()} />
      <Tool icon={RemoveFormatting} name="Remove formatting" onClick={() => run().unsetAllMarks().clearNodes().run()} />
      <Gap />
      <Tool icon={List} name="Bullet list" on={is.bullets} onClick={() => run().toggleBulletList().run()} />
      <Tool icon={ListOrdered} name="Numbered list" on={is.numbers} onClick={() => run().toggleOrderedList().run()} />
      <Tool icon={Quote} name="Quote" on={is.quote} onClick={() => run().toggleBlockquote().run()} />
      <Tool icon={Minus} name="Line" onClick={() => run().setHorizontalRule().run()} />
      <Gap />
      <Tool icon={AlignLeft} name="Left" on={is.left} onClick={() => run().toggleTextAlign('left').run()} />
      <Tool icon={AlignCenter} name="Centre" on={is.center} onClick={() => run().toggleTextAlign('center').run()} />
      <Tool icon={AlignRight} name="Right" on={is.right} onClick={() => run().toggleTextAlign('right').run()} />
      <Gap />
      <Tool icon={Link2} name="Link" on={is.link} onClick={() => void setLink()} />
      {is.link && <Tool icon={Link2Off} name="Remove link" onClick={() => run().extendMarkRange('link').unsetLink().run()} />}
      <Tool icon={uploading ? Loader2 : ImagePlus} name={uploading ? 'The photo is being uploaded' : 'Add photo'} spin={uploading} disabled={uploading} onClick={() => picker.current?.click()} />
      {is.photo && <Tool icon={Captions} name="Photo text" onClick={() => void setPhotoText()} />}
      <Tool icon={Table} name="Table" on={is.table} disabled={is.table} onClick={() => run().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()} />
      <Gap />
      <Tool icon={Undo2} name="Undo" disabled={!is.canUndo} onClick={() => run().undo().run()} />
      <Tool icon={Redo2} name="Redo" disabled={!is.canRedo} onClick={() => run().redo().run()} />
      <input
        ref={picker}
        type="file"
        accept={PHOTO_TYPES}
        aria-label="Photo for the text"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (file) void askPhotoText('', 'Without text').then((alt) => onPhoto(file, alt ?? ''));
        }}
      />
      {is.table && (
        <div className="flex w-full flex-wrap gap-1 border-t border-fg/10 pt-2">
          <TableTool onClick={() => run().addRowAfter().run()}>Add row</TableTool>
          <TableTool onClick={() => run().addColumnAfter().run()}>Add column</TableTool>
          <TableTool onClick={() => run().deleteRow().run()}>Delete row</TableTool>
          <TableTool onClick={() => run().deleteColumn().run()}>Delete column</TableTool>
          <TableTool onClick={() => run().deleteTable().run()}>Delete table</TableTool>
        </div>
      )}
    </div>
  );
}

const Gap = () => <span aria-hidden="true" className="mx-1 h-5 w-px bg-fg/10" />;

function Tool({ icon: Icon, name, on, spin, disabled, onClick }: { icon: LucideIcon; name: string; on?: boolean; spin?: boolean; disabled?: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      title={name}
      aria-label={name}
      aria-pressed={on}
      disabled={disabled}
      onClick={onClick}
      className={`flex h-8 w-8 items-center justify-center rounded-md transition disabled:opacity-40 ${on ? 'bg-info-500/20 text-info-400' : 'text-ink-300 hover:bg-fg/10 hover:text-heading'}`}
    >
      <Icon className={`h-4 w-4 ${spin ? 'animate-spin' : ''}`} />
    </button>
  );
}

const TableTool = ({ onClick, children }: { onClick: () => void; children: ReactNode }) => (
  <button type="button" onClick={onClick} className="rounded-md border border-fg/10 px-2 py-1 text-xs text-ink-300 hover:bg-fg/10 hover:text-heading">{children}</button>
);
