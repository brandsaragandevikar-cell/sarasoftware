import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Asks before a link of the CMS takes the person away from unsaved text. The Back button and a closed window
 * cannot be asked; the safety copy (backup.ts) is there for them.
 */
export function useLeaveGuard(active: boolean, mayLeave: () => Promise<boolean>): void {
  const navigate = useNavigate();
  useEffect(() => {
    if (!active) return;
    const onClick = (event: MouseEvent) => {
      const link = event.target instanceof Element ? event.target.closest('a') : null;
      const path = link?.getAttribute('href');
      if (!link || !path?.startsWith('/') || link.target === '_blank' || link.isContentEditable) return;
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      event.stopPropagation();
      void mayLeave().then((leave) => leave && navigate(path));
    };
    // Before React and the router get the click
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  });
}
