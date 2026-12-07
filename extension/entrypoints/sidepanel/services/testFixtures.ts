/** Shared test data. Only imported by *.test.ts files, so it never ships in the extension. */
import type { ExtractedArticle, SummaryResponse } from '../types';

export function makeArticle(overrides: Partial<ExtractedArticle> = {}): ExtractedArticle {
  return {
    url: 'https://example.com/ml',
    title: 'Intro to ML',
    siteName: 'example.com',
    author: 'Ada',
    excerpt: null,
    paragraphs: ['Machine learning finds patterns.'],
    content: 'Machine learning finds patterns.',
    wordCount: 4,
    readingTimeMinutes: 1,
    method: 'readability',
    ...overrides,
  };
}

/** Same keys as the backend's SummaryResponse (see backend/tests/test_api.py). */
export const SAMPLE_SUMMARY: SummaryResponse = {
  main_idea: 'Computers can learn patterns from examples.',
  key_points: ['Models learn from data.', 'People still need to check results.'],
  vocabulary: [
    { term: 'Model', definition: 'A program that learned from examples.', example: 'A spam filter.' },
    { term: 'Dataset', definition: 'A collection of examples.', example: null },
  ],
  word_count: 4,
  reading_time_minutes: 1,
  truncated: false,
  provider: 'openai',
  model: 'gpt-5-mini',
};
