/** Average adult reading speed, in words per minute. */
export const WORDS_PER_MINUTE = 220;

export function countWords(text: string): number {
  const words = text.trim().split(/\s+/);
  return words[0] === '' ? 0 : words.length;
}

/** Estimated minutes to read, rounded up, at least 1 for non-empty text. */
export function estimateReadingTime(wordCount: number): number {
  return wordCount === 0 ? 0 : Math.max(1, Math.ceil(wordCount / WORDS_PER_MINUTE));
}
