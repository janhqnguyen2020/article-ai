import type { ExtractedArticle, SummaryResponse } from '../types';
import { Card } from './Card';

interface Props {
  article: ExtractedArticle;
  /** When present, show the backend's counts (same 220 wpm rule, computed server-side). */
  summary?: SummaryResponse;
}

/** Reading stats for the extracted article. */
export function Overview({ article, summary }: Props) {
  const minutes = summary?.reading_time_minutes ?? article.readingTimeMinutes;
  const words = summary?.word_count ?? article.wordCount;
  return (
    <Card title="Overview">
      <dl className="grid grid-cols-2 gap-3">
        <Stat label="Reading time" value={`${minutes} min`} />
        <Stat label="Words" value={words.toLocaleString()} />
      </dl>
      {article.excerpt && (
        <p className="mt-3 text-sm text-slate-600 dark:text-slate-300">{article.excerpt}</p>
      )}
      {article.method === 'fallback' && (
        <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
          This page doesn’t look like an article, so we used all of its visible text. Results may
          include menus or other clutter.
        </p>
      )}
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="text-xs text-slate-500 dark:text-slate-400">{label}</dt>
      <dd className="text-xl font-semibold">{value}</dd>
    </div>
  );
}
