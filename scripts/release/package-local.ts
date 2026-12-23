import {archive,publishCopy} from './archive.ts';
import { mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { dependencies, runtimeNotices } from './licenses.ts';
import { assertBuildIdentity, hash, snapshot } from './static-assets.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { openingCatalog } from '../../src/domain/content/opening.ts';
import { stableSerialize } from '../../src/domain/content/ordering.ts';

const root = resolve(import.meta.dirname, '../..');
const entry = staticContentManifest;
if (entry.status !== 'ready') throw new Error('Refusing to package an invalid manifest.');
const manifest = entry.manifest;
const { assets, inventory, digest } = await snapshot(join(root, 'dist'));
const packageInfo = JSON.parse(await readFile(join(root, 'package.json'), 'utf8'));
assertBuildIdentity(assets, manifest);
const catalog = createDirectory(manifest,windowsCatalog,catalogIdentity.digest);
if (catalogIdentity.version !== packageInfo.version || catalogIdentity.version!==catalog.catalog?.version
  || 'sha256:'+hash(Buffer.from(stableSerialize(windowsCatalog)))!==catalogIdentity.digest
  || !catalog.catalog || 'sha256:'+hash(Buffer.from(stableSerialize(openingCatalog(catalog.catalog))))!==catalogIdentity.openingDigest
  || ![...assets].some(([key,asset])=>key.endsWith('.js') && asset.body.includes(catalogIdentity.openingDigest))
  || ![...assets].some(([key,asset])=>key.endsWith('.js') && asset.body.includes(catalogIdentity.digest))
  || assets.get('/THIRD-PARTY-NOTICES.txt')?.body.toString() !== await runtimeNotices()) {
  throw new Error('Build, manifest, dependency notices or app version out of sync. Run npm run build.');
}

const directory = join(root, process.argv.includes('--smoke-test') ? '.tmp/test-packages' : 'releases');
await mkdir(directory, {recursive: true});
const folder = await mkdtemp(join(directory, `Microsoftica-${digest.slice(0,10)}-`));
const files=new Map<string,Buffer>();
const put = async (path: string, value: Buffer | string) => {
  await writeFile(join(folder, path), value, {flag: 'wx'});
  if(process.argv.includes('--zip'))files.set(path,typeof value==='string'?Buffer.from(value):value);
};
await mkdir(join(folder,'dist/assets'), { recursive: true });
for (const {name} of inventory) {
  const asset = assets.get(`/${name}`);
  if (!asset) throw new Error('Static build changed.');
  await put(`dist/${name}`, asset.body);
}

const helpers = ['scripts/release/serve.ts', 'scripts/release/static-assets.ts', 'scripts/release/transport.ts', 'config/security-headers.ts'];
await mkdir(join(folder,'scripts/release'), {recursive: true});
await mkdir(join(folder,'config'));
for (const name of helpers) await put(name, await readFile(join(root, name)));
await put('package.json', JSON.stringify({private: true, type: 'module', engines: packageInfo.engines}, null, 2));
await put('Read me.txt', `Encyclopedia Microsoftica · Windows atlas ${catalogIdentity.version}

1. Extract the whole folder. Use a computer with Node.js 24.11.1.
2. On Windows, double-click Open Microsoftica.cmd. Otherwise run
   node scripts/release/serve.ts
   from this folder and visit http://127.0.0.1:4173/ in your browser.
3. Keep the window open while you learn. Press Ctrl+C to stop.

Choose any of ${catalogIdentity.paths.length} diagrams. The first map shows a file read.
Select 256 bytes and Simulate. Open Trace and choose Start trace or
step through by hand. Select Your simulation to see your own result.
Use All topics to explore other parts of Windows. To read a definition
without leaving an article, select a phrase and choose Look up.
The five languages share the same teaching model in each lab. Edited
code never runs. All machine data and file names are examples.

No npm install, Microsoft account or internet connection is needed.
Microsoft Learn links require internet access when you choose to open them.
Learning data lives in this browser profile at this local address. Export
your work before clearing browser data or changing computers.

This independent educational project is unaffiliated with Microsoft.
Source information is in the atlas. Dependency licenses are included
in dist/THIRD-PARTY-NOTICES.txt.
`.replaceAll('\n', '\r\n'));
await put('release.json', JSON.stringify({
  format: 2, appVersion: packageInfo.version, pack: manifest.pack.packId, version: manifest.pack.version,
  atlas:catalogIdentity,
  builtAt: manifest.generatedAt, contentDigest: manifest.digest, staticDigest: digest, assets: inventory,
  lockSha256: hash(await readFile(join(root, 'package-lock.json'))),
  compiler: manifest.reports, dependencies: await dependencies(),
},null,2));
if ((await snapshot(join(folder, 'dist'))).digest !== digest) throw new Error('Copy verification failed.');
// Publish the launcher only after the complete staged snapshot verifies.
await put('Open Microsoftica.cmd', [
  '@echo off', 'setlocal', 'cd /d "%~dp0"', 'where.exe node.exe >nul 2>nul',
  'if errorlevel 1 (', '  echo Please install Node.js 24.11.1 and try again.', '  pause', '  exit /b 1', ')',
  'node.exe scripts/release/serve.ts --open', 'if errorlevel 1 pause', '',
].join('\r\n'));
console.info(`Verified local edition: ${folder}\nSHA-256 ${digest}`);
// ZIP only the bytes published during this run. An unrelated file in a
// release directory is never a candidate for the package.
if(process.argv.includes('--zip')){
  const base='Microsoftica-Atlas-'+catalogIdentity.version;
  const zip=archive(base,files,manifest.generatedAt);
  const name=base+'-Windows.zip';
  const sha256=await publishCopy(join(directory,name),zip);
  console.info(JSON.stringify({name,files:files.size,bytes:zip.length,sha256}));
}
