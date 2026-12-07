import { useActiveArticle } from './hooks/useActiveArticle';
import { Header } from './components/Header';
import { Overview } from './components/Overview';
import { ArticleText } from './components/ArticleText';
import { LoadingState } from './components/LoadingState';
import { ErrorState } from './components/ErrorState';

export default function App() {
  const { state, refresh } = useActiveArticle();

  return (
    <main className="mx-auto flex min-h-screen max-w-2xl flex-col gap-4 p-4">
      {state.status === 'loading' && <LoadingState />}
      {state.status === 'error' && <ErrorState error={state.error} onRetry={refresh} />}
      {state.status === 'ready' && (
        <>
          <Header article={state.article} onRefresh={refresh} />
          <Overview article={state.article} />
          <ArticleText article={state.article} />
        </>
      )}
    </main>
  );
}
