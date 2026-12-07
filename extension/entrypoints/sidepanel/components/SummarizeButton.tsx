interface Props {
  loading: boolean;
  onClick: () => void;
}

/** The main call to action. Disabled while a summary is generating to prevent duplicate requests. */
export function SummarizeButton({ loading, onClick }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      aria-busy={loading}
      className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-base font-semibold text-white shadow-sm transition-colors hover:bg-blue-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-wait disabled:bg-blue-400 dark:disabled:bg-blue-800"
    >
      {loading ? (
        <>
          <span
            aria-hidden="true"
            className="h-4 w-4 animate-spin rounded-full border-2 border-white/40 border-t-white"
          />
          Summarizing…
        </>
      ) : (
        <>
          <span aria-hidden="true">✨</span>
          Summarize Article
        </>
      )}
    </button>
  );
}
