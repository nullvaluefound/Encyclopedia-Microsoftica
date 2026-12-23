import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, expect, it } from 'vitest';
import { runtimeNotices } from '../../scripts/release/licenses.ts';
import { verifyNotices } from '../../scripts/release/verify-notices.ts';
import { encoding } from '../../scripts/release/transport.ts';
import { assertBuildIdentity, snapshot } from '../../scripts/release/static-assets.ts';

const fixtures: string[] = [];
async function fixture() {
  const directory = await mkdtemp(join(tmpdir(), 'microsoftica-release-'));
  fixtures.push(directory);
  return directory;
}
afterEach(async () => {
  await Promise.all(fixtures.splice(0).map((path) => rm(path, {recursive:true, force:true})));
});

it('checks bundled license text independently and rejects an empty license even with a notice', async () => {
  const root = await fixture();
  const dir = join(root, 'node_modules', 'testing');
  const pkg = { name: 'testing', version:'1.2.3', license:'MIT' };
  await mkdir(dir, {recursive:true});
  await writeFile(join(root, 'package-lock.json'), JSON.stringify({packages: {'node_modules/testing':pkg}}));
  await writeFile(join(dir, 'package.json'), JSON.stringify(pkg));
  await writeFile(join(dir, 'NOTICE.md'), 'Fixture attribution.');
  await writeFile(join(dir, 'LICENSE'), '  \n');
  await expect(runtimeNotices(root)).rejects.toThrow('Empty license');
  await writeFile(join(dir,'LICENSE'), 'Fixture license text\r\nLine two');
  const actual = await runtimeNotices(root);
  await verifyNotices(root, actual);
  await expect(verifyNotices(root, actual.replace('Fixture license','Changed'))).rejects.toThrow('LICENSE');
  await expect(verifyNotices(root, actual.replace('Fixture attribution','Changed'))).rejects.toThrow('NOTICE');
});

it('checks lazy dependencies and a matching build generation even if the content digest is unchanged', async () => {
  const root = await fixture();
  const bundle = join(root,'assets');
  await mkdir(bundle);
  await writeFile(join(root,'index.html'), '<script type="module" src="/assets/index-12345678.js"></script>');
  for (const path of ['atlas.svg','THIRD-PARTY-NOTICES.txt','security-headers.example','assets/index-12345678.css']) {
    await writeFile(join(root,path),'Fixture.');
  }
  const identity = { digest:'sha256:fixture', generatedAt:'2026-12-16T00:00:00.000Z' };
  await writeFile(join(bundle,'index-12345678.js'),
    `${JSON.stringify(identity)};import("./Graph-AbCd1234.js"); const preload=["assets/Graph-EFGH5678.css"];`);
  await expect(snapshot(root)).rejects.toThrow('Missing asset Graph-AbCd1234.js');
  await writeFile(join(bundle,'Graph-AbCd1234.js'),'export default 1');
  await expect(snapshot(root)).rejects.toThrow('Missing asset Graph-EFGH5678.css');
  await writeFile(join(bundle,'Graph-EFGH5678.css'),'div{}');
  const {assets} = await snapshot(root);
  assertBuildIdentity(assets, identity);
  expect(() => assertBuildIdentity(assets, {...identity, generatedAt:'2026-12-17T00:00:00.000Z'})).toThrow('identity');
});

it('negotiates compressed snapshots without overriding weight or identity exclusions', () => {
  expect(encoding(undefined, true)).toBe('identity');
  expect(encoding('', true)).toBe('identity');
  expect(encoding('gzip, deflate, BR, zstd', true)).toBe('br');
  expect(encoding('br; q=0.40', true)).toBe('identity');
  expect(encoding('br; q=0.40, identity;q=0.1', true)).toBe('br');
  expect(encoding('br, identity', false)).toBe('identity');
  expect(encoding('BR;Q=1.000, *;q=0', false)).toBe('br');
  expect(encoding('deflate, *', true)).toBe('br');
  expect(encoding('br;q=0,*;q=1', true)).toBe('identity');
  expect(encoding('br;q=0, br, *', true)).toBe('identity');
  expect(encoding('br;q=1.2, *', true)).toBe('identity');
  expect(encoding('gzip, identity;q=0', true)).toBeNull();
  expect(encoding('*;q=0', true)).toBeNull();
  expect(encoding('br;q=0, identity;q=0', true)).toBeNull();
});
