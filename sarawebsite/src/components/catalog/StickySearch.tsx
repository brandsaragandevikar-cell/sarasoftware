import { Container } from '@/components/layout/primitives';
import { SearchBar } from '@/components/layout/SearchBar';

/**
 * The search box over a list of products. It stays below the menu bar while the products scroll past,
 * except on a phone held sideways, where the two would take a third of the screen.
 */
export function StickySearch({ words = '' }: { words?: string }) {
  return (
    <div className="top-[var(--header-height-compact)] z-30 border-b border-line bg-body py-3 [@media(min-height:30rem)]:sticky">
      <Container>
        <div className="max-w-xl">
          <SearchBar key={words} initial={words} />
        </div>
      </Container>
    </div>
  );
}
