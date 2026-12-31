'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui';
import { NativeSelect } from '@/components/ui/native-select';
import { Slider } from '@/components/ui/slider';
import { listingHref, type ListingQuery } from '@/lib/catalog/listing-query';
import { pageForm } from '@/lib/utils/pages';
import { grams } from '@/lib/catalog/weight';

/** So several presses of an arrow key load the list only once */
const WAIT_MS = 250;

/**
 * Lowest and highest net weight, with a slider or two lists. The first and the last stop mean "no limit".
 * Without JavaScript the lists work as a plain form.
 */
export function WeightFilter({ basePath, query, stops }: { basePath: string; query: ListingQuery; stops: number[] }) {
  const router = useRouter();
  const timer = useRef<number>(undefined);
  const last = stops.length - 1;
  const { minWeight, maxWeight } = query;
  const inAddress = [minWeight === undefined ? 0 : stops.indexOf(minWeight), maxWeight === undefined ? last : stops.indexOf(maxWeight)];

  const [[from, to], setChosen] = useState(inAddress);
  // Another address (Back, "Clear", another filter) moves the handles as well
  const address = [...inAddress, ...stops].join();
  const [seen, setSeen] = useState(address);
  if (seen !== address) {
    setSeen(address);
    setChosen(inAddress);
  }

  useEffect(() => () => window.clearTimeout(timer.current), []);

  // Each list leaves out what the other one rules out, but always has its own weight
  const lowest = stops.slice(0, Math.max(to, from + 1));
  const highestFrom = Math.min(from + 1, to);

  const apply = (low: number, high: number) => {
    setChosen([low, high]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => {
      const limits = { minWeight: low === 0 ? undefined : stops[low], maxWeight: high === last ? undefined : stops[high] };
      router.push(listingHref(basePath, { ...query, ...limits, page: 1 }), { scroll: false });
    }, WAIT_MS);
  };

  const { action, fields } = pageForm(listingHref(basePath, { ...query, minWeight: undefined, maxWeight: undefined, page: 1 }));
  return (
    <form action={action}>
      {fields.map(([name, value], i) => (
        <input key={i} type="hidden" name={name} value={value} />
      ))}
      <Slider
        min={0}
        max={last}
        minStepsBetweenThumbs={1}
        value={[from, to]}
        onValueChange={([low, high]) => setChosen([low, high])}
        onValueCommit={([low, high]) => apply(low, high)}
        handles={['Lowest net weight', 'Highest net weight']}
        say={(i) => grams(stops[i])}
      />
      {/* One dot under the slider for each stop; the padding is half a handle, as the handles stay inside the line */}
      <div className="flex justify-between px-2" aria-hidden>
        {stops.map((stop) => (
          <span key={stop} className="h-1 w-1 rounded-full bg-line-strong" />
        ))}
      </div>
      <div className="mt-3 flex items-center gap-2 text-sm text-ink-muted">
        <NativeSelect
          name="minWeight"
          aria-label="Lowest net weight"
          value={from === 0 ? '' : stops[from]}
          onChange={(e) => apply(e.target.selectedIndex, to)}
          className="h-10 min-w-0 px-2"
        >
          {lowest.map((stop, i) => (
            <option key={stop} value={i === 0 ? '' : stop}>
              {grams(stop)}
            </option>
          ))}
        </NativeSelect>
        to
        <NativeSelect
          name="maxWeight"
          aria-label="Highest net weight"
          value={to === last ? '' : stops[to]}
          onChange={(e) => apply(from, highestFrom + e.target.selectedIndex)}
          className="h-10 min-w-0 px-2"
        >
          {stops.slice(highestFrom).map((stop, i) => (
            <option key={stop} value={highestFrom + i === last ? '' : stop}>
              {grams(stop)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <noscript>
        <Button type="submit" variant="outline" size="sm" className="mt-3">
          Apply weight
        </Button>
      </noscript>
      <p className="mt-2 text-xs text-ink-muted">Designs without a net weight are left out when you choose one.</p>
    </form>
  );
}
