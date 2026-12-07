import type { VocabularyTerm } from '../types';
import { Card } from './Card';

export function Vocabulary({ terms }: { terms: VocabularyTerm[] }) {
  if (terms.length === 0) return null;
  return (
    <Card title="Important vocabulary">
      <dl className="divide-y divide-slate-100 dark:divide-slate-700">
        {terms.map((t) => (
          <div key={t.term} className="py-2.5 first:pt-0 last:pb-0">
            <dt className="text-sm font-semibold">{t.term}</dt>
            <dd className="mt-0.5 text-sm text-slate-700 dark:text-slate-300">{t.definition}</dd>
            {t.example && (
              <dd className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-medium">Example:</span> {t.example}
              </dd>
            )}
          </div>
        ))}
      </dl>
    </Card>
  );
}
