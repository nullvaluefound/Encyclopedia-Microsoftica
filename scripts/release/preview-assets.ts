import { resolve } from 'node:path';
import type { Plugin } from 'vite';
import { snapshot } from './static-assets.ts';
import { staticResponses } from './transport.ts';

// Exercise the same security headers, compression and asset inventory as
// the packaged launcher. Vite performs host validation before this hook.
export function previewAssets(): Plugin {
  return {
    name: 'local-release-assets',
    async configurePreviewServer({ config, middlewares }) {
      // The development watcher rebuilds in place. Read its latest files
      // on every refresh through Vite's normal static middleware.
      if (config.build.watch) return;
      const { assets } = await snapshot(resolve(config.root, config.build.outDir));
      const serve = staticResponses(assets);
      middlewares.use((req, res, next) => {
        if (req.method === 'GET' || req.method === 'HEAD') serve(req, res);
        else next();
      });
    },
  };
}
