# AI Article Summarizer

A Chrome extension that helps you understand webpages: main idea, reading time, key points, vocabulary, quizzes, and flashcards in plain English.

**Status: Milestone 1.** The extension opens a side panel, extracts the article from the active tab with Mozilla Readability, and shows the title, word count, reading time, and extracted text. No AI yet.

```
article-ai/
├── extension/   Chrome extension (WXT + React + TypeScript + Tailwind)
└── backend/     FastAPI + OpenAI (Phase 2, not created yet)
```

## Run the extension locally

Requires Node 20+.

```bash
cd extension
npm install
npm run dev        # opens a fresh Chrome with the extension loaded, with hot reload
```

Or load it into your normal Chrome:

```bash
npm run build      # outputs extension/.output/chrome-mv3
```

1. Go to `chrome://extensions` and turn on **Developer mode**.
2. Click **Load unpacked** and select `extension/.output/chrome-mv3`.
3. Pin the extension (puzzle-piece icon, then the pin).
4. Open an article and click the toolbar icon. The side panel opens and shows the extracted article.

Other scripts: `npm run compile` (type-check), `npm run zip` (package for the Web Store), `npm run icons` (regenerate the toolbar icons).

## How it works

1. **Toolbar click** → `background.ts` has told Chrome to open the side panel when the icon is clicked.
2. **Side panel loads** → `useActiveArticle` finds the active tab.
3. **Snapshot** → `chrome.scripting.executeScript` runs a tiny function in the page that returns its HTML and visible text.
4. **Extraction** → the side panel parses that HTML and runs Readability on it. If the page doesn't look like an article (e.g. a homepage or web app), it falls back to the page's visible text and says so.
5. **Stats** → word count and reading time (220 words/minute) are calculated locally, not by the AI.
6. The panel re-extracts automatically when you switch tabs or a page finishes loading. **Refresh** re-reads pages that load content late.

### Permissions

| Permission | Why |
|---|---|
| `sidePanel` | Show the UI in Chrome's side panel |
| `activeTab` | One-time access to the tab when you click the icon |
| `scripting` | Read the page's HTML to extract the article |
| `optional_host_permissions` (http/https) | Asked for only if you click **Allow access**, so the panel can follow you to other tabs without another icon click |

The extension doesn't read browsing history and only reads a page when the panel is open on it.

## Key files (`extension/`)

| File | Purpose |
|---|---|
| `wxt.config.ts` | WXT config and Manifest V3 settings (name, permissions, Tailwind plugin) |
| `entrypoints/background.ts` | Service worker: makes the toolbar icon open the side panel |
| `entrypoints/sidepanel/index.html`, `main.tsx` | Side panel page and React entry point |
| `entrypoints/sidepanel/App.tsx` | Switches between loading, error, and article views |
| `entrypoints/sidepanel/hooks/useActiveArticle.ts` | Extracts the current tab's article and re-runs on tab changes |
| `entrypoints/sidepanel/services/extractor.ts` | Page snapshot, Readability extraction, fallbacks, error classification |
| `entrypoints/sidepanel/services/readingTime.ts` | Word count and reading-time math |
| `entrypoints/sidepanel/types.ts` | `ExtractedArticle` (the future backend request payload) and error types |
| `entrypoints/sidepanel/components/` | `Header`, `Overview`, `ArticleText`, `LoadingState`, `ErrorState`, `Card` |
| `scripts/generate-icons.mjs` | Generates the PNG toolbar icons without extra dependencies |

## Manual test checklist

- A news or blog article → correct title, site, and author, with clean paragraphs.
- A long article (e.g. Wikipedia) → sensible word count and reading time; "Show more" expands.
- A homepage or web app → yellow "doesn't look like an article" notice.
- `chrome://extensions` or the Chrome Web Store → a "can't be summarized" message.
- With the panel open, switch to another tab → it re-extracts, or offers **Allow access**.

## Roadmap

1. ✅ Extension foundation (this milestone)
2. FastAPI backend + OpenAI `/api/summarize`
3. Show the main idea, key points, and vocabulary in the panel
4. Quizzes, flashcards, Explain Simply, Ask AI
5. Sharing, export, saved articles (SQLite)
6. Testing, deployment, Web Store
