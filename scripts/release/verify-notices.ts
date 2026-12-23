import { strict as assert } from 'node:assert';
import { readFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';

// Independent of the Vite emitter. Check the distributed text against each
// runtime package in the lockfile, including repeated nested dependencies.
export async function verifyNotices(root: string, text: string) {
  type Entry = { dev?: boolean; version: string; license: string };
  const lock = JSON.parse(await readFile(join(root, 'package-lock.json'), 'utf8')) as { packages: Record<string, Entry> };
  const packages = Object.entries(lock.packages).filter(([path, entry]) => path && !entry.dev);
  const [heading, ...sections] = text.split('\n\n----------------------------------------------------------------\n\n');
  assert.equal(heading, 'Encyclopedia Microsoftica · Third-party notices');
  assert.equal(sections.length, packages.length, 'Notices count differs from the runtime lock set.');
  for (const [index, [path, item]] of packages.entries()) {
    assert.ok(/^node_modules\/[\w./@-]+$/.test(path) && !path.split('/').includes('..'));
    const name = path.split('node_modules/').at(-1);
    const [title, ...lines] = (sections[index] ?? '').split('\n');
    assert.equal(title, `${name} ${item.version} (${item.license})`);
    const files = await readdir(join(root, path));
    const licenses = files.filter((file) => /^licen[cs]e(?:\.txt|\.md)?$/i.test(file));
    assert.ok(licenses.length, `Missing license for ${name}`);
    const notices = files.filter((file) => /^notice(?:\.txt|\.md)?$/i.test(file));
    for (const file of [...licenses, ...notices]) {
      const expected = (await readFile(join(root, path, file), 'utf8')).replaceAll('\r\n','\n').trim();
      assert.ok(expected && lines.join('\n').includes(expected), `Missing or altered ${file} for ${name}`);
    }
  }
}
