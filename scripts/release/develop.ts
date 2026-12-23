import { resolve } from 'node:path';
import { build, preview } from 'vite';

// Development deliberately uses Vite's build watcher. The ordinary HMR runtime
// needs an inline preamble and style injection, both forbidden by the atlas.
const outDir = resolve(import.meta.dirname, '../../.tmp/watch/dist');
const result = await build({ build: { outDir, emptyOutDir: true, watch: {}, minify: false } });
if (!('on' in result)) throw new Error('A Vite watcher is required.');
let site: Awaited<ReturnType<typeof preview>> | undefined;
result.on('event', async (event) => {
  if (event.code === 'ERROR') {
    console.error(event.error.message);
  } else if (event.code === 'END' && !site) {
    site = await preview({ build: { outDir, watch: {} }, preview: { host: '127.0.0.1', port: 5173, strictPort: true } });
    site.printUrls();
    console.info('Refresh the page after each build. Run npm run content:compile after editing the pack.');
  }
});
