/**
 * Article extraction.
 *
 * 1. Find the active tab.
 * 2. Inject a tiny function into the page that returns its HTML (+ visible text as a fallback).
 * 3. Parse that HTML here in the side panel and run Mozilla Readability on it.
 *
 * Parsing in the side panel (instead of the page) means we never ship a library into
 * every website, and the page's own scripts can't interfere with Readability.
 */
import { Readability, isProbablyReaderable } from '@mozilla/readability';
import { ExtractionError, type ExtractedArticle } from '../types';
import { countWords, estimateReadingTime } from './readingTime';

/** Hard cap on how much text we keep, protecting the UI (and later, AI costs). */
const MAX_CHARS = 200_000;

/** Elements whose text becomes a paragraph in the output. */
const BLOCK_SELECTOR = 'p, h1, h2, h3, h4, h5, h6, li, blockquote, pre, figcaption, td';

interface PageSnapshot {
  html: string;
  url: string;
  title: string;
  visibleText: string;
}

export async function getActiveTab() {
  const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) throw new ExtractionError('no-tab', 'No active tab found.');
  return tab;
}

function isSupportedUrl(url: string | undefined): boolean {
  if (!url) return true; // Without host access Chrome may hide the URL; let injection decide.
  if (!/^https?:/i.test(url)) return false; // chrome://, edge://, about:, file:, extension pages
  if (/^https:\/\/chromewebstore\.google\.com|^https:\/\/chrome\.google\.com\/webstore/i.test(url)) {
    return false; // Chrome blocks extensions from scripting the Web Store
  }
  return true;
}

/** "https://example.com/*" style pattern for permission requests. */
function originPattern(url: string | undefined): string | undefined {
  try {
    return url ? `${new URL(url).origin}/*` : undefined;
  } catch {
    return undefined;
  }
}

async function snapshotPage(tabId: number, url: string | undefined): Promise<PageSnapshot> {
  try {
    const [result] = await browser.scripting.executeScript({
      target: { tabId },
      // Runs inside the page. Must be self-contained (no outer variables).
      func: () => ({
        html: document.documentElement.outerHTML,
        url: location.href,
        title: document.title,
        visibleText: document.body?.innerText ?? '',
      }),
    });
    if (!result?.result) throw new Error('Script returned no result.');
    return result.result as PageSnapshot;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (/cannot access|permission|host/i.test(message)) {
      throw new ExtractionError(
        'needs-permission',
        'Chrome hasn’t given this extension access to this page yet.',
        originPattern(url),
      );
    }
    if (/cannot be scripted|extensions gallery|chrome:\/\//i.test(message)) {
      throw new ExtractionError('unsupported-page', 'Chrome doesn’t allow extensions to read this page.');
    }
    throw new ExtractionError('unknown', `Couldn’t read this page: ${message}`);
  }
}

function toParagraphs(html: string, fallbackText: string): string[] {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const blocks = Array.from(doc.querySelectorAll(BLOCK_SELECTOR))
    // Skip blocks nested inside another matched block (e.g. <p> inside <li>) to avoid duplicates.
    .filter((el) => !el.parentElement?.closest(BLOCK_SELECTOR))
    .map((el) => normalize(el.textContent ?? ''))
    .filter(Boolean);
  return blocks.length > 0 ? blocks : splitPlainText(fallbackText);
}

function splitPlainText(text: string): string[] {
  return text
    .split(/\n\s*\n|\n/)
    .map(normalize)
    .filter(Boolean);
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

/** Keep whole paragraphs until we hit MAX_CHARS. */
function truncate(paragraphs: string[]): string[] {
  const kept: string[] = [];
  let total = 0;
  for (const p of paragraphs) {
    if (total + p.length > MAX_CHARS) break;
    kept.push(p);
    total += p.length + 2;
  }
  return kept;
}

export async function extractActiveArticle(): Promise<ExtractedArticle> {
  const tab = await getActiveTab();
  if (!isSupportedUrl(tab.url)) {
    throw new ExtractionError(
      'unsupported-page',
      'This page can’t be summarized. Open a regular website (http or https) and try again.',
    );
  }

  const page = await snapshotPage(tab.id!, tab.url);
  const doc = new DOMParser().parseFromString(page.html, 'text/html');

  // Make relative links resolve against the real page URL.
  const base = doc.createElement('base');
  base.href = page.url;
  doc.head.prepend(base);

  // Readability mutates the document it's given, so check readerability first.
  const readerable = isProbablyReaderable(doc);
  const parsed = new Readability(doc).parse();

  let paragraphs: string[];
  let method: ExtractedArticle['method'];
  if (parsed?.content && (readerable || (parsed.length ?? 0) > 500)) {
    paragraphs = toParagraphs(parsed.content, parsed.textContent ?? '');
    method = 'readability';
  } else {
    // Not article-shaped (app, homepage, feed…): fall back to what the user sees.
    paragraphs = splitPlainText(page.visibleText);
    method = 'fallback';
  }

  paragraphs = truncate(paragraphs);
  const content = paragraphs.join('\n\n');
  const wordCount = countWords(content);
  if (wordCount === 0) {
    throw new ExtractionError('empty', 'We couldn’t find any readable text on this page.');
  }

  return {
    url: page.url,
    title: normalize(parsed?.title || page.title || tab.title || 'Untitled page'),
    siteName: parsed?.siteName ?? safeHostname(page.url),
    author: parsed?.byline ? normalize(parsed.byline) : null,
    excerpt: parsed?.excerpt ? normalize(parsed.excerpt) : null,
    paragraphs,
    content,
    wordCount,
    readingTimeMinutes: estimateReadingTime(wordCount),
    method,
  };
}

function safeHostname(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return null;
  }
}

/** Ask the user to let us read this site. Must be called from a click handler. */
export async function requestSiteAccess(patterns: string[]): Promise<boolean> {
  return browser.permissions.request({ origins: patterns });
}
