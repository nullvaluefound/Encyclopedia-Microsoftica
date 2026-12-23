import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { join, resolve } from 'node:path';
import { securityHeaders } from '../../config/security-headers.ts';
import { staticResponses } from './transport.ts';
import { snapshot } from './static-assets.ts';

const root = resolve(import.meta.dirname, '../..');
const hostname = '127.0.0.1';
const port = 4173;
const host = `${hostname}:${port}`;
const home = `http://${host}/`;

async function run() {
  const record = JSON.parse(await readFile(join(root, 'release.json'), 'utf8'));
  const {assets, digest} = await snapshot(join(root, 'dist'));
  if (record.staticDigest !== digest) throw new Error('The release files do not match.');

  const serve = staticResponses(assets);
  const server = createServer((request, response) => {
    const allowed = request.headers.host === host && (request.method === 'GET' || request.method === 'HEAD');
    if (!allowed) {
      response.writeHead(403, { ...securityHeaders, 'Cache-Control': 'no-store' });
      response.end();
      return;
    }
    serve(request, response);
  });
  server.on('error', () => {
    console.error('Local port 4173 is unavailable. Close any previous copy and try again.');
    process.exitCode = 1;
  });
  server.listen(port, hostname, () => {
    console.log(`Encyclopedia Microsoftica is ready. Open ${home}`);
    console.log('Keep this window open while learning. Press Ctrl+C to stop.');
    if (process.platform === 'win32' && process.argv.includes('--open')) {
      const browser = spawn('explorer.exe', [home], {windowsHide: true, stdio: 'ignore'});
      browser.on('error', () => console.info('Open the address above in your browser.'));
      browser.unref();
    }
  });
}

try {
  await run();
} catch {
  console.error('Missing or mismatched files. Extract the complete Microsoftica folder again.');
  process.exitCode = 1;
}
