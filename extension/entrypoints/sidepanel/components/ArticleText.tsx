import { useState } from 'react';
import type { ExtractedArticle } from '../types';
import { Card } from './Card';

const PREVIEW_PARAGRAPHS = 6;

/** The extracted article text, collapsed to a preview by default. Mainly for checking extraction quality. */
export function ArticleText({ article }: { article: ExtractedArticle }) {
  const [expanded, setExpanded] = useState(false);
  const shown = expanded ? article.paragraphs : article.paragraphs.slice(0, PREVIEW_PARAGRAPHS);
  const hidden = article.paragraphs.length - shown.length;

  return (
    <Card title="Extracted text">
      <div className="space-y-3 text-sm leading-relaxed">
        {shown.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
      </div>
      {(hidden > 0 || expanded) && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          className="mt-3 text-sm font-medium text-blue-600 hover:underline dark:text-blue-400"
        >
          {expanded ? 'Show less' : `Show ${hidden} more paragraph${hidden === 1 ? '' : 's'}`}
        </button>
      )}
    </Card>
  );
}
