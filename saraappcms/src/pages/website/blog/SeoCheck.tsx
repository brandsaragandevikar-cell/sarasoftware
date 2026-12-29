import { useDeferredValue } from 'react';
import { CircleAlert, CircleCheck } from 'lucide-react';
import { useWatch, type Control } from 'react-hook-form';
import { WEBSITE_ORIGIN } from '../websiteApi';
import type { ArticleForm } from './article';
import { googleResult, seoChecks } from './seo';

/** The article as a result in Google, and what can make it better. It advises only. */
export function SeoCheck({ control }: { control: Control<ArticleForm, unknown, ArticleForm> }) {
  const form = useDeferredValue(useWatch({ control }) as ArticleForm);
  const result = googleResult(form);
  const checks = seoChecks(form);
  const good = checks.filter((c) => c.ok).length;

  return (
    <div className="space-y-5">
      <div>
        <p className="mb-1.5 text-sm font-medium text-ink-400">In Google it looks like this</p>
        <div className="rounded-xl border border-fg/10 bg-canvas p-4">
          <p className="truncate text-xs text-ink-400">{new URL(WEBSITE_ORIGIN).host} › {result.address}</p>
          <p className="mt-1 break-words text-[17px] leading-snug text-info-400">{result.title}</p>
          <p className="mt-1 break-words text-[13px] text-ink-400">{result.description || 'Google takes some words of the text when there is no description.'}</p>
        </div>
      </div>
      <div>
        <p className="mb-2 text-sm font-medium text-ink-400">Check for Google: {good} of {checks.length} are good</p>
        <ul aria-label="Check for Google" className="space-y-2">
          {checks.map((c) => (
            <li key={c.id} className="flex items-start gap-2 text-[13px]">
              {c.ok ? <CircleCheck className="mt-0.5 h-4 w-4 shrink-0 text-success-400" aria-label="Good" /> : <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning-400" aria-label="Can be better" />}
              <span className={c.ok ? 'text-ink-400' : 'text-heading'}>{c.text}</span>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
