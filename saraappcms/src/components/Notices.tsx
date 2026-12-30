import { Toaster } from 'sonner';
import { useThemeStore } from '../store/themeStore';

const BELOW_TOP_BAR = { top: 72 };

/** The place of the messages from utils/notify. Stands once in App; colours are in index.css. */
export function Notices() {
  const theme = useThemeStore((s) => s.theme);
  return (
    <Toaster
      className="notices"
      position="top-right"
      offset={BELOW_TOP_BAR}
      mobileOffset={BELOW_TOP_BAR}
      theme={theme}
      closeButton
      expand
      containerAriaLabel="Messages"
      toastOptions={{ closeButtonAriaLabel: 'Close message' }}
    />
  );
}
