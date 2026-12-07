import type { ExtractedArticle } from '../types';

interface Props {
  article: ExtractedArticle;
  onRefresh: () => void;
}

/** Article title, site, and author, plus a refresh button for pages that load content late. */
export function Header({ article, onRefresh }: Props) {
  const meta = [article.siteName, article.author].filter(Boolean).join(' · ');
  return (
    <header className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        {meta && <p className="truncate text-xs text-slate-500 dark:text-slate-400">{meta}</p>}
        <h1 className="text-lg font-semibold leading-snug">
          <a href={article.url} target="_blank" rel="noreferrer" className="hover:underline">
            {article.title}
          </a>
        </h1>
      </div>
      <button
        type="button"
        onClick={onRefresh}
        title="Re-read this page"
        className="shrink-0 rounded-lg border border-slate-300 px-2.5 py-1 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700"
      >
        ↻ Refresh
      </button>
    </header>
  );
}
