import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import type { Row } from '@tanstack/react-table';
import { blocksOf } from './pages.ts';

const BLOCK = 50;
/** Drawn before a block comes into view, so that normal scrolling never shows an empty part */
const AHEAD = '1200px 0px';

interface Props<T> {
  rows: Row<T>[];
  columnCount: number;
  scrollBox: RefObject<HTMLDivElement | null>;
  drawRow: (row: Row<T>) => ReactNode;
}

/**
 * The rows of a long page. Only the blocks near the visible part are drawn, the others are one empty row of the same
 * height: 1,00,000 drawn rows would stop the browser.
 */
export function LongRows<T>({ rows, columnCount, scrollBox, drawRow }: Props<T>) {
  const first = useRef<HTMLTableSectionElement>(null);
  const [rowHeight, setRowHeight] = useState(56);
  useLayoutEffect(() => {
    if (first.current) setRowHeight(first.current.offsetHeight / Math.min(BLOCK, rows.length));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once: a guess for blocks that were never drawn
  }, []);

  return blocksOf(rows, BLOCK).map((block, i) => (
    <Block key={block[0].id} bodyRef={i === 0 ? first : undefined} startsDrawn={i < 2} guess={block.length * rowHeight} columnCount={columnCount} scrollBox={scrollBox}>
      {() => block.map(drawRow)}
    </Block>
  ));
}

function Block({ bodyRef, startsDrawn, guess, columnCount, scrollBox, children }: {
  bodyRef?: RefObject<HTMLTableSectionElement | null>;
  startsDrawn: boolean;
  guess: number;
  columnCount: number;
  scrollBox: RefObject<HTMLDivElement | null>;
  children: () => ReactNode;
}) {
  const own = useRef<HTMLTableSectionElement>(null);
  const body = bodyRef ?? own;
  const [drawn, setDrawn] = useState(startsDrawn);
  const [height, setHeight] = useState<number | null>(null);

  useEffect(() => {
    let wasDrawn = startsDrawn;
    const watcher = new IntersectionObserver(
      (entries) => {
        const near = entries[entries.length - 1].isIntersecting;
        if (!near && wasDrawn && body.current) setHeight(body.current.offsetHeight);
        wasDrawn = near;
        setDrawn(near);
      },
      { root: scrollBox.current, rootMargin: AHEAD },
    );
    watcher.observe(body.current!);
    return () => watcher.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startsDrawn only counts at the start
  }, [body, scrollBox]);

  return (
    <tbody ref={body}>
      {drawn ? children() : <tr aria-hidden="true"><td colSpan={columnCount} style={{ height: height ?? guess, padding: 0 }} /></tr>}
    </tbody>
  );
}
