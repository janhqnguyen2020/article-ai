import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

// See https://wxt.dev/api/config.html
export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  vite: () => ({
    plugins: [tailwindcss()],
  }),
  manifest: {
    name: 'AI Article Summarizer',
    description: 'Understand articles faster: summaries, key points, and vocabulary in plain English.',
    // Minimal permissions:
    // - sidePanel: show our UI in Chrome's side panel
    // - activeTab: temporary access to the tab when the user clicks our icon
    // - scripting: read the page's HTML so we can extract the article
    permissions: ['sidePanel', 'activeTab', 'scripting'],
    // Requested at runtime, per site, only if the user clicks "Allow access".
    optional_host_permissions: ['http://*/*', 'https://*/*'],
    action: {
      default_title: 'Summarize this page',
    },
  },
});
