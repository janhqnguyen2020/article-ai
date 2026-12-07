export function LoadingState({ message = 'Reading this page…' }: { message?: string }) {
  return (
    <div role="status" className="flex flex-1 flex-col items-center justify-center gap-3 py-16 text-slate-500">
      <span className="h-8 w-8 animate-spin rounded-full border-4 border-slate-300 border-t-blue-600" />
      <p className="text-sm">{message}</p>
    </div>
  );
}
