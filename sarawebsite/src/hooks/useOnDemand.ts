'use client';

import { useCallback, useState, type ComponentType } from 'react';

/**
 * A part of the page that is not in the first load, so that the pages stay light.
 * Unlike with next/dynamic, a download that fails (no signal, or the website was updated meanwhile) does not
 * replace the whole page by the error page: nothing opens, and the next try downloads it again.
 * `load` must be a constant outside the component.
 */
export function useOnDemand<P>(load: () => Promise<ComponentType<P>>) {
  const [Part, setPart] = useState<ComponentType<P> | null>(null);
  const fetchPart = useCallback(
    () =>
      load().then(
        (part) => setPart(() => part),
        () => undefined,
      ),
    [load],
  );
  return [Part, fetchPart] as const;
}
