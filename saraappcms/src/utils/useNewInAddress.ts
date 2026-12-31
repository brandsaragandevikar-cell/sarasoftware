import { useEffect, useEffectEvent } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * Opens the window for a new entry when the address ends in "?new=1" (the quick actions of the Dashboard). That part
 * leaves the address at once, so a reload or Back does not open the window again.
 */
export function useNewInAddress(open: () => void): void {
  const [params, setParams] = useSearchParams();
  const wanted = params.get('new') === '1';
  const openNow = useEffectEvent(() => {
    const rest = new URLSearchParams(params);
    rest.delete('new');
    setParams(rest, { replace: true });
    open();
  });
  useEffect(() => {
    if (wanted) openNow();
  }, [wanted]);
}
