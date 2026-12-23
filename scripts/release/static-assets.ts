import { createHash } from 'node:crypto';
import { lstat, readFile, readdir } from 'node:fs/promises';
import { extname, join } from 'node:path';

const exact = ['index.html', 'atlas.svg', 'THIRD-PARTY-NOTICES.txt', 'security-headers.example'];
const hashedAsset = /^assets\/[a-zA-Z0-9_.-]+-[a-zA-Z0-9_-]{8,}\.(?:css|js|svg|woff2)$/;
export type Inventory = { name: string; sha256: string; bytes: number }[];
export type Asset = { type: string; body: Buffer };
const mime: Record<string,string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.example': 'text/plain; charset=utf-8',
};

export function hash(data: Buffer | string) {
  return createHash('sha256').update(data).digest('hex');
}

// Requests are exact map lookups. A URL can never become a file-system path.
export async function snapshot(directory: string) {
  for (const folder of [directory, join(directory,'assets')]) {
    if (!(await lstat(folder)).isDirectory()) throw new Error('Expected ordinary build directories.');
  }
  const names = [
    ...(await readdir(directory)).filter((name) => name !== 'assets'),
    ...(await readdir(join(directory, 'assets'))).map((name) => `assets/${name}`),
  ].sort();
  if (!exact.every((name) => names.includes(name)) || !names.some((name) => name.endsWith('.js'))
      || !names.some((name) => name.endsWith('.css'))) throw new Error('Incomplete static build.');
  const inventory: Inventory = [];
  const assets = new Map<string, Asset>();
  for (const name of names) {
    if (!(exact.includes(name) || hashedAsset.test(name))) throw new Error(`Unexpected output file: ${name}`);
    const path = join(directory, name);
    if (!(await lstat(path)).isFile()) throw new Error('Expected regular files.');
    const body = await readFile(path);
    if (!body.length) throw new Error('Empty file in static build.');
    const type = mime[extname(name)];
    if (!type) throw new Error('Unknown asset type.');
    inventory.push({name, sha256: hash(body), bytes: body.length});
    assets.set(`/${name}`, {type, body});
  }
  const index = assets.get('/index.html');
  if (!index) throw new Error('Missing index.');
  for (const [,path] of index.body.toString().matchAll(/(?:href|src)="([^"]+)"/g)) {
    if (!assets.has(path) && !path.startsWith('https://learn.microsoft.com/')) {
      throw new Error('The document refers to a missing resource.');
    }
  }
  // Vite emits both relative ES imports and a preload table containing
  // assets/... paths. Lazy chunks and styles need to be available offline.
  for (const [name, file] of assets) {
    if (!name.endsWith('.js') && !name.endsWith('.css')) continue;
    const references = /["'\x60(](?:\.\/|\/?assets\/)([\w.-]+\.(?:js|css|svg|woff2))(?=["'\x60)])/g;
    for (const [, reference] of file.body.toString().matchAll(references)) {
      if (!assets.has(`/assets/${reference}`)) throw new Error(`Missing asset ${reference} from ${name}`);
    }
  }
  assets.set('/', index);
  return {assets, inventory, digest: hash(JSON.stringify(inventory))};
}

// The content digest intentionally excludes generation time. Recompiling an
// unchanged pack can therefore leave a stale build with the same digest.
export function assertBuildIdentity(assets: Map<string, Asset>, manifest: { digest: string; generatedAt: string }) {
  const bundled = [...assets].some(([name, file]) => name.endsWith('.js') &&
    file.body.includes(manifest.digest) && file.body.includes(manifest.generatedAt));
  if (!bundled) throw new Error('Build and manifest identity differ. Run npm run build.');
}
