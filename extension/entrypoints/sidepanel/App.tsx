import { useActiveArticle } from './hooks/useActiveArticle';
import { Header } from './components/Header';
import { Overview } from './components/Overview';
import { ArticleText } from './components/ArticleText';
import { LoadingState } from './components/LoadingState';
import { ErrorState } from './components/ErrorState';
import { SummarySection } from './components/SummarySection';
import { useSummary } from './hooks/useSummary';

export default function App() {
  const { state, refresh } = useActiveArticle();
  const article = state.status === 'ready' ? state.article : null;
  const { state: summary, summarize } = useSummary(article);

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-4 p-4">
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={refresh} />}
      {article && (
        <>
          <Header article={article} onRefresh={refresh} />
          <Overview article={article} summary={summary.status === 'ready' ? summary.summary : undefined} />
          <SummarySection state={summary} onSummarize={summarize} />
          <ArticleText article={article} />
        </>
      )}
    </main>
  );
}
