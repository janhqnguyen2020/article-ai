import { useState } from 'react';
import { requestSiteAccess } from '../services/extractor';
import type { ExtractionError } from '../types';

interface Props {
  error: ExtractionError;
  onRetry: () => void;
}

export function ErrorState({ error, onRetry }: Props) {
  const [denied, setDenied] = useState(false);
  const needsPermission = error.kind === 'needs-permission';
  // If Chrome hid the tab's URL from us, we can only ask for all sites.
  const patterns = error.originPattern ? [error.originPattern] : ['http://*/*', 'https://*/*'];

  async function grantAccess() {
    const granted = await requestSiteAccess(patterns);
    if (granted) onRetry();
    else setDenied(true);
  }

  return (
    <div role="alert" className="flex flex-1 flex-col items-center justify-center gap-4 py-16 text-center">
      <p className="text-3xl">📄</p>
      <p className="max-w-xs text-sm text-slate-600 dark:text-slate-300">{error.message}</p>
      {needsPermission && (
        <p className="max-w-xs text-xs text-slate-500">
          Tip: clicking the extension’s toolbar icon on a page also gives it one-time access.
        </p>
      )}
      {denied && <p className="text-xs text-red-600">Access wasn’t granted.</p>}
      <div className="flex gap-2">
        {needsPermission && (
          <button
            type="button"
            onClick={grantAccess}
            className="rounded-lg bg-blue-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-blue-700"
          >
            {error.originPattern ? 'Allow access to this site' : 'Allow access to all sites'}
          </button>
        )}
        {error.kind !== 'unsupported-page' && (
          <button
            type="button"
            onClick={onRetry}
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm hover:bg-slate-100 dark:border-slate-600 dark:hover:bg-slate-700"
          >
            Try again
          </button>
        )}
      </div>
    </div>
  );
}
