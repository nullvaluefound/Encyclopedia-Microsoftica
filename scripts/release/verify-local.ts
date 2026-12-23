import { strict as assert } from 'node:assert';
import { spawn, execFileSync } from 'node:child_process';
import { once } from 'node:events';
import { appendFile, readFile } from 'node:fs/promises';
import { brotliDecompressSync } from 'node:zlib';
import { request } from 'node:http';
import { join, resolve, relative } from 'node:path';
import { chromium } from '@playwright/test';
import { securityHeaders } from '../../config/security-headers.ts';
import { verifyNotices } from './verify-notices.ts';

const root = resolve(import.meta.dirname, '../..');
const output = execFileSync(process.execPath, ['scripts/release/package-local.ts','--smoke-test'], {cwd: root, encoding:'utf8', windowsHide:true, timeout:30_000});
const folder = /^Verified local edition: (.+)$/m.exec(output)?.[1]?.trim();
if (!folder || !/^Microsoftica-[a-f0-9]{10}-\w{6}$/.test(relative(join(root,'.tmp/test-packages'),folder))) {
  throw new Error('Smoke test did not create a disposable package.');
}
const record = JSON.parse(await readFile(join(folder,'release.json'), 'utf8'));
await verifyNotices(root, await readFile(join(folder, 'dist/THIRD-PARTY-NOTICES.txt'), 'utf8'));
const start = () => spawn(process.execPath, ['scripts/release/serve.ts'], {cwd: folder, windowsHide:true});
function startup(server: ReturnType<typeof start>) {
  const signal = AbortSignal.timeout(10_000);
  return Promise.race([once(server.stdout, 'data', { signal }), once(server, 'exit', { signal })]);
}
const origin = 'http://127.0.0.1:4173';
const probe = (path: string, method = 'GET', host = '127.0.0.1:4173') => new Promise<number>((done, reject) => {
  const req = request(origin, { path, method, signal: AbortSignal.timeout(5000), headers: { Host: host } }, (response) => {
    response.resume();
    done(response.statusCode ?? 0);
  });
  req.on('error',reject);
  req.end();
});

const server = start();
try {
  const ready = await startup(server);
  if (!String(ready[0]).includes('is ready')) throw new Error('Test port in use, or package failed to load.');
  assert.equal(await probe('/','HEAD'), 200);
  assert.equal(await probe('/','POST'), 403);
  assert.equal(await probe('/','GET','example.invalid:4173'), 403);
  for (const path of ['/package.json','/release.json','/scripts/release/serve.ts','/../config/security-headers.ts',
    '/%2e%2e%2fREADME.md', '/api', '/assets/', '/?unexpected=yes']) {
    assert.equal(await probe(path), 404);
  }
  const script = record.assets.find((item: {name:string}) => /assets\/atlas-content-.*\.js$/.test(item.name));
  assert.ok(script);
  const path = '/' + script.name;
  const expected = await readFile(join(folder, 'dist', script.name));
  const send = async (accept: string, method = 'GET') => {
    const req = request(origin, {
      path, method, headers:{'Accept-Encoding':accept}, signal:AbortSignal.timeout(5_000),
    });
    const pending = once(req, 'response');
    req.end();
    const [response] = await pending as [import('node:http').IncomingMessage];
    const chunks: Buffer[] = [];
    for await (const chunk of response) chunks.push(chunk);
    assert.equal(response.headers.vary, 'Accept-Encoding');
    assert.equal(response.headers['cache-control'], 'no-store');
    assert.equal(response.headers['content-security-policy'],securityHeaders['Content-Security-Policy']);
    return {status:response.statusCode, headers:response.headers, bytes:Buffer.concat(chunks)};
  };
  const plain = await send('br;q=0, gzip');
  assert.equal(plain.status, 200);
  assert.equal(plain.headers['content-encoding'], undefined);
  assert.deepEqual(plain.bytes, expected);
  const packed = await send('gzip, br');
  assert.equal(packed.status, 200);
  assert.equal(packed.headers['content-encoding'], 'br');
  assert.equal(Number(packed.headers['content-length']), packed.bytes.length);
  assert.ok(packed.bytes.length < expected.length);
  assert.deepEqual(brotliDecompressSync(packed.bytes), expected);
  const head = await send('br', 'HEAD');
  assert.equal(head.status, 200);
  assert.equal(head.headers['content-encoding'], 'br');
  assert.equal(Number(head.headers['content-length']), packed.bytes.length);
  assert.equal(head.bytes.length, 0);
  assert.equal((await send('*;q=0')).status, 406);
  console.log('Compressed and plain transfers, HEAD, refusal and response headers passed.');
  const browser = await chromium.launch({ timeout: 15_000 });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(10_000);
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    const response = await page.goto(origin, { waitUntil: 'networkidle' });
    assert.equal(response?.status(),200);
    for (const [name,value] of Object.entries(securityHeaders)) assert.equal(await response?.headerValue(name), value);
    assert.equal(await page.locator('[data-content-digest]').getAttribute('data-content-digest'), record.contentDigest);
    assert.equal(await page.locator('[data-atlas-digest]').getAttribute('data-atlas-digest'),record.atlas.digest);
    await page.locator('.lab-actions .primary').click();
    await page.locator('.lab-result').waitFor();
    await page.locator('[data-action=matrix]').click();
    await page.locator('.matrix [data-edge-id]').first().waitFor();
    await page.locator('[data-action=graph]').click();
    await page.locator('.react-flow .graph-node').first().waitFor();
    await page.locator('[data-action=simulation]').click();
    await page.locator('.cm-content').waitFor();
    await page.locator('[data-topic="workflow.file-open"]').click();
    assert.equal(await page.locator('[data-event-id]').count(),15);
    assert.deepEqual(errors, []);
    console.log('Packaged Chromium page, content digest, headers and static route checks passed.');
  } finally { await browser.close(); }
} finally {
  if (server.exitCode === null) {
    const stopped = once(server, 'exit', { signal: AbortSignal.timeout(5000) });
    server.kill();
    await stopped;
  }
}
await appendFile(join(folder,'dist/index.html'), '\n<!-- simulated interrupted copy -->');
const interrupted = start();
try {
  const [exit] = await startup(interrupted);
  assert.equal(exit, 1);
  console.log('Interrupted-copy check passed.');
} finally {
  if (interrupted.exitCode === null) interrupted.kill();
}
