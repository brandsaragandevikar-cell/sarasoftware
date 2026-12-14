import Link from 'next/link';

const links = [
  { name: 'My Gold SIP', href: '/schemes/suvarna-samruddhi#enroll' },
  { name: 'About Us', href: '/about' },
  { name: 'Blog', href: '/blog' },
  { name: 'Contact Us', href: '/contact' },
  { name: 'FAQs', href: '/faq' },
];

/**
 * Thin bar under the top bar (same height): today's 22K gold rate on the left, quick links on
 * the right. On phones only the rate shows; the links are in the menu.
 */
export function InfoBar({ goldRate22k }: { goldRate22k?: number }) {
  return (
    <div className="border-b border-line bg-tint text-ink-soft">
      <div className="container-site flex min-h-[calc(2.25rem-1px)] items-center justify-between gap-4 py-1.5 text-xs sm:text-sm">
        {goldRate22k ? (
          <Link href="/gold-rate-today" className="whitespace-nowrap font-medium hover:text-primary">
            Gold 22K: <span className="text-primary">₹{goldRate22k.toLocaleString('en-IN')}/10 gm</span>
          </Link>
        ) : (
          <span />
        )}
        <nav aria-label="Quick links" className="hidden md:block">
          <ul className="flex items-center gap-6">
            {links.map((l) => (
              <li key={l.href}>
                <Link href={l.href} className="transition-colors hover:text-primary">
                  {l.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </div>
  );
}
