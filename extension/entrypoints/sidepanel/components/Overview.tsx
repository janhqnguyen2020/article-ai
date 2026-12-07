import type { ExtractedArticle } from '../types';
import { Card } from './Card';

/** Reading stats. In Phase 3 this will also show the AI-generated main idea. */
export function Overview({ article }: { article: ExtractedArticle }) {
  return (
    <Card title="Overview">
      <dl className="grid grid-cols-2 gap-3">
        <Stat label="Reading time" value={`${article.readingTimeMinutes} min`} />
        <Stat label="Words" value={article.wordCount.toLocaleString()} />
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
