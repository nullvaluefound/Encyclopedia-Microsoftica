import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { securityHeaders } from './config/security-headers.ts';
import { previewAssets } from './scripts/release/preview-assets.ts';
import { licenseNotices } from './scripts/release/licenses.ts';

import { projectPages } from './config/pages.ts';

export default defineConfig({
  plugins: [react(), licenseNotices(), previewAssets(), projectPages()],
  build: {
    sourcemap: false,
    target: 'es2022',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            // Keep diagrams out of the opening map. Their arithmetic is also used by the
            // catalog verifier, so bundling their dependencies here would reverse the split.
            { name: 'lesson-figures', test: /ui[\\/]workbench[\\/](?:\w+Figures|FigureControls)\.tsx$/, includeDependenciesRecursively:false },
            { name: 'atlas-opening', test: /generated[\\/]windows[\\/]opening\.json$/ },
            { name: 'atlas-content', test: /content[\\/]packs[\\/]windows[\\/]catalog\.json$/ },
            { name: 'atlas-systems', test: /content[\\/]packs[\\/]windows[\\/]systems\.json$/ },
            { name: 'atlas-internals', test: /content[\\/]packs[\\/]windows[\\/]internals\.json$/ },
            { name: 'atlas-enterprise', test: /content[\\/]packs[\\/]windows[\\/]enterprise\.json$/ },
            { name: 'atlas-platform', test: /content[\\/]packs[\\/]windows[\\/]platform\.json$/ },
            { name: 'atlas-extended', test: /content[\\/]packs[\\/]windows[\\/]extended\.json$/ },
            { name: 'atlas-libraries', test: /content[\\/]packs[\\/]windows[\\/]libraries\.json$/ },
            { name: 'atlas-operations', test: /content[\\/]packs[\\/]windows[\\/]operations\.json$/ },
            { name: 'atlas-components', test: /content[\\/]packs[\\/]windows[\\/]components\.json$/ },
            { name: 'atlas-facilities', test: /content[\\/]packs[\\/]windows[\\/]facilities\.json$/ },
            { name: 'atlas-listings', test: /content[\\/]packs[\\/]windows[\\/](listings|observed)\.json$/ },
            { name: 'atlas-infrastructure', test: /content[\\/]packs[\\/]windows[\\/]infrastructure\.json$/ },
            { name: 'atlas-programs', test: /content[\\/]packs[\\/]windows[\\/]programs\.json$/ },
            { name: 'atlas-references', test: /content[\\/]packs[\\/]windows[\\/]sources\.json$/ },
            { name: 'atlas-articles', test: /content[\\/]packs[\\/]windows[\\/](articles|practice)\.json$/ },
            { name: 'atlas-bindings', test: /content[\\/]packs[\\/]windows[\\/]bindings\.json$/ },
            { name: 'react', test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/ },
            { name: 'storage', test: /node_modules[\\/]dexie[\\/]/ },
            { name: 'validation', test: /node_modules[\\/]zod[\\/]/ },
          ],
        },
      },
    },
  },
  server: {
    host: '127.0.0.1',
    strictPort: true,
    headers: securityHeaders,
  },
  preview: {
    host: '127.0.0.1',
    strictPort: true,
    headers: securityHeaders,
  },
});
