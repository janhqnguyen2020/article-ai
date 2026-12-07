/**
 * Background service worker.
 *
 * Its only job right now: make clicking the toolbar icon open the side panel.
 * (Later: context menu "Explain with AI" and the keyboard shortcut.)
 */
export default defineBackground(() => {
  browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch((error: unknown) => console.error('Failed to set side panel behavior:', error));
});
