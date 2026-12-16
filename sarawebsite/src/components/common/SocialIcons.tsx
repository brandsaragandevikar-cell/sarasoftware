import { site } from '@/config/site';
import { cn } from '@/lib/utils/cn';

/** Small inline SVG brand icons (lucide no longer ships brand logos). Hidden when no links are configured. */
const icons = {
  instagram: (
    <path d="M12 2.2c3.2 0 3.6 0 4.8.1 1.2.1 1.8.2 2.2.4.6.2 1 .5 1.4.9.4.4.7.8.9 1.4.2.4.4 1 .4 2.2.1 1.3.1 1.6.1 4.8s0 3.6-.1 4.8c-.1 1.2-.2 1.8-.4 2.2-.2.6-.5 1-.9 1.4-.4.4-.8.7-1.4.9-.4.2-1 .4-2.2.4-1.3.1-1.6.1-4.8.1s-3.6 0-4.8-.1c-1.2-.1-1.8-.2-2.2-.4-.6-.2-1-.5-1.4-.9-.4-.4-.7-.8-.9-1.4-.2-.4-.4-1-.4-2.2C2.2 15.6 2.2 15.2 2.2 12s0-3.6.1-4.8c.1-1.2.2-1.8.4-2.2.2-.6.5-1 .9-1.4.4-.4.8-.7 1.4-.9.4-.2 1-.4 2.2-.4C8.4 2.2 8.8 2.2 12 2.2zm0 4.7a5.1 5.1 0 1 0 0 10.2 5.1 5.1 0 0 0 0-10.2zm0 8.4a3.3 3.3 0 1 1 0-6.6 3.3 3.3 0 0 1 0 6.6zm5.3-9.8a1.2 1.2 0 1 0 0 2.4 1.2 1.2 0 0 0 0-2.4z" />
  ),
  facebook: <path d="M14 8.5V6.8c0-.8.5-1 .9-1h2.4V2.1L14 2c-3.6 0-4.4 2.7-4.4 4.4v2.1H7.5v3.8h2.1V22H14v-9.7h3l.4-3.8H14z" />,
  youtube: (
    <path d="M21.6 7.2a2.6 2.6 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.6 2.6 0 0 0 2.4 7.2 27 27 0 0 0 2 12a27 27 0 0 0 .4 4.8 2.6 2.6 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.6 2.6 0 0 0 1.8-1.8A27 27 0 0 0 22 12a27 27 0 0 0-.4-4.8zM10 15V9l5.2 3L10 15z" />
  ),
};

/** `circled`: larger gold icons in outlined circles (footer). */
export function SocialIcons({
  className,
  social = site.social,
  circled = false,
}: {
  className?: string;
  social?: Record<string, string>;
  circled?: boolean;
}) {
  const links = (Object.entries(social) as [keyof typeof icons, string][]).filter(([, url]) => url);
  if (links.length === 0) return null;
  return (
    <div className={cn('flex items-center gap-3', className)}>
      {links.map(([name, url]) => (
        <a key={name} href={url} target="_blank" rel="noopener noreferrer" aria-label={`SARA on ${name}`} className={circled ? 'flex h-12 w-12 items-center justify-center rounded-full border border-gold-light text-gold-light transition-colors hover:bg-gold-light hover:text-footer' : 'opacity-90 hover:opacity-100'}>
          <svg viewBox="0 0 24 24" className={cn('fill-current', circled ? 'h-6 w-6' : 'h-4 w-4')} aria-hidden>
            {icons[name]}
          </svg>
        </a>
      ))}
    </div>
  );
}
