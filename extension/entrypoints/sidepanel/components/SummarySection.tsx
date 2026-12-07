import type { SummaryState } from '../hooks/useSummary';
import type { SummaryError } from '../types';
import { Card } from './Card';
import { KeyPoints } from './KeyPoints';
import { SummarizeButton } from './SummarizeButton';
import { Vocabulary } from './Vocabulary';

interface Props {
  state: SummaryState;
  onSummarize: () => void;
}

/** Everything AI-related in the side panel: the button, progress, errors, and results. */
export function SummarySection({ state, onSummarize }: Props) {
  return (
    <div className="flex flex-col gap-4">
      {/* Screen readers announce progress and results as they change. */}
      <p aria-live="polite" className="sr-only">
        {state.status === 'loading' && 'Generating summary. This can take up to a minute.'}
        {state.status === 'ready' && 'Summary ready.'}
        {state.status === 'error' && `Summary failed. ${state.error.message}`}
      </p>

      {state.status !== 'ready' && (
        <SummarizeButton loading={state.status === 'loading'} onClick={onSummarize} />
      )}

      {state.status === 'idle' && (
        <p className="-mt-2 text-center text-xs text-slate-500 dark:text-slate-400">
          Sends the article text to your summary server to get the main idea, key points, and vocabulary.
        </p>
      )}

      {state.status === 'loading' && <SummarySkeleton />}

      {state.status === 'error' && <SummaryErrorCard error={state.error} onRetry={onSummarize} />}

      {state.status === 'ready' && (
        <>
          <Card title="Main idea">
            <p className="text-base leading-relaxed">{state.summary.main_idea}</p>
            {state.summary.truncated && (
              <p className="mt-3 rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-amber-900/30 dark:text-amber-200">
                This article is very long, so only its beginning was summarized.
              </p>
            )}
          </Card>
          <KeyPoints points={state.summary.key_points} />
          <Vocabulary terms={state.summary.vocabulary} />
          <p className="text-center text-xs text-slate-400 dark:text-slate-500">
            Summarized by {state.summary.provider === 'mock' ? 'the mock provider (not real AI)' : state.summary.model}.
            AI can make mistakes, so check important details against the article.
          </p>
        </>
      )}
    </div>
  );
}

function SummaryErrorCard({ error, onRetry }: { error: SummaryError; onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200"
    >
      <p className="font-semibold">Couldn’t summarize this article</p>
      <p className="mt-1">{error.message}</p>
      {error.kind === 'offline' && (
        <p className="mt-2 text-xs">
          Start it from <code className="rounded bg-red-100 px-1 dark:bg-red-900/60">article-ai/backend</code>:{' '}
          <code className="rounded bg-red-100 px-1 dark:bg-red-900/60">.venv/Scripts/python -m uvicorn app.main:app --reload</code>
        </p>
      )}
      {error.retryable && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-3 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-sm font-medium text-red-800 hover:bg-red-100 dark:border-red-800 dark:bg-transparent dark:text-red-200 dark:hover:bg-red-900/40"
        >
          Try again
        </button>
      )}
    </div>
  );
}

/** Placeholder shapes while the AI works, so the layout doesn't jump. */
function SummarySkeleton() {
  const bar = 'h-3 animate-pulse rounded bg-slate-200 dark:bg-slate-700';
  return (
    <div aria-hidden="true" className="flex flex-col gap-4">
      <Card title="Main idea">
        <div className="space-y-2">
          <div className={`${bar} w-full`} />
          <div className={`${bar} w-11/12`} />
          <div className={`${bar} w-2/3`} />
        </div>
      </Card>
      <Card title="Key points">
        <div className="space-y-3">
          <div className={`${bar} w-full`} />
          <div className={`${bar} w-5/6`} />
          <div className={`${bar} w-3/4`} />
        </div>
      </Card>
      <p className="text-center text-xs text-slate-500">This can take up to a minute for long articles.</p>
    </div>
  );
}
