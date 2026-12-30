'use client';

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { inParts } from '@/lib/contacts/in-parts';

const BLOCK = 50;
/** Drawn before a block comes into view, so that normal scrolling never shows an empty part */
const AHEAD = '1200px 0px';

/**
 * The rows of a long page. Only the blocks near the visible part are drawn, the others are one empty row of the
 * same height: thousands of drawn rows would stop the browser. Same idea as LongRows in the CMS.
 */
export function LongRows<T extends { id: string }>({ rows, columnCount, drawRow }: {
  rows: T[];
  columnCount: number;
  drawRow: (row: T) => ReactNode;
}) {
  const first = useRef<HTMLTableSectionElement>(null);
  const [rowHeight, setRowHeight] = useState(49);
  // Once: a guess for blocks that were never drawn
  useLayoutEffect(() => {
    if (first.current) setRowHeight(first.current.offsetHeight / Math.min(BLOCK, first.current.rows.length));
  }, []);

  return inParts(rows, BLOCK).map((block, i) => (
    <Block key={block[0].id} bodyRef={i === 0 ? first : undefined} startsDrawn={i < 2} guess={block.length * rowHeight} columnCount={columnCount}>
      {() => block.map(drawRow)}
    </Block>
  ));
}

function Block({ bodyRef, startsDrawn, guess, columnCount, children }: {
  bodyRef?: React.RefObject<HTMLTableSectionElement | null>;
  startsDrawn: boolean;
  guess: number;
  columnCount: number;
  children: () => ReactNode;
}) {
  const own = useRef<HTMLTableSectionElement>(null);
  const body = bodyRef ?? own;
  const [drawn, setDrawn] = useState(startsDrawn);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    const element = body.current!;
    const watcher = new IntersectionObserver(
      (entries) => {
        const near = entries[entries.length - 1].isIntersecting;
        // The rows are still there: remember their height before they go
        if (!near && !element.querySelector(':scope > tr[aria-hidden]')) setHeight(element.offsetHeight);
        setDrawn(near);
      },
      // The dashboard scrolls inside <main>, not in the window
      { root: element.closest('main'), rootMargin: AHEAD },
    );
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [body]);

  return (
    <tbody ref={body}>
      {drawn ? children() : <tr aria-hidden="true"><td colSpan={columnCount} style={{ height: height ?? guess, padding: 0 }} /></tr>}
    </tbody>
  );
}
