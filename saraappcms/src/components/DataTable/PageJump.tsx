import { useState } from 'react';
import { pageFrom } from './pages.ts';

/** "Page [3] of 135": type a page number and press Enter, or click outside the box, to go there. */
export function PageJump({ page, pageCount, onGo }: { page: number; pageCount: number; onGo: (page: number) => void }) {
  const [typed, setTyped] = useState<string | null>(null);
  const go = () => {
    const next = typed === null ? null : pageFrom(typed, pageCount);
    setTyped(null);
    if (next !== null && next !== page) onGo(next);
  };
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      Page
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        aria-label={`Page number, 1 to ${pageCount}`}
        title="Type a page number and press Enter"
        value={typed ?? page.toLocaleString('en-IN')}
        disabled={pageCount <= 1}
        onFocus={(e) => e.target.select()}
        onChange={(e) => setTyped(e.target.value)}
        onBlur={go}
        onKeyDown={(e) => {
          if (e.key === 'Enter') go();
          if (e.key === 'Escape') setTyped(null);
        }}
        style={{ width: `${Math.max(3, pageCount.toLocaleString('en-IN').length) + 2}ch` }}
        className="rounded border border-fg/10 bg-canvas px-1 py-0.5 text-center text-heading outline-none focus:border-info-500 focus:ring-1 focus:ring-info-500 disabled:opacity-60"
      />
      of {pageCount.toLocaleString('en-IN')}
    </span>
  );
}
