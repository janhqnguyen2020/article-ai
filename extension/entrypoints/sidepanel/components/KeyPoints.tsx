import { Card } from './Card';

export function KeyPoints({ points }: { points: string[] }) {
  if (points.length === 0) return null;
  return (
    <Card title="Key points">
      <ol className="space-y-2">
        {points.map((point, i) => (
          <li key={i} className="flex gap-3 text-sm leading-relaxed">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700 dark:bg-blue-900/50 dark:text-blue-300"
            >
              {i + 1}
            </span>
            <span>{point}</span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
