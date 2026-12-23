import { readdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { Plugin } from 'vite';

type LockedPackage = {
  version: string;
  license?: string;
  integrity?: string;
  dev?: boolean;
  optional?: boolean;
};
const root = resolve(import.meta.dirname, '../..');

export async function dependencies(directory = root) {
  const file = await readFile(join(directory, 'package-lock.json'), 'utf8');
  const lock = JSON.parse(file) as { packages: Record<string, LockedPackage> };
  return Object.entries(lock.packages).filter(([path]) => path).map(([path, entry]) => {
    const name = path.split('node_modules/').at(-1);
    if (!name || !/^(?:node_modules\/(?:@[\w.-]+\/)?[\w.-]+\/?)+$/.test(path)
        || path.split('/').some((part) => part === '..' || part === '.')) {
      throw new Error('Unexpected dependency name');
    }
    return { path, name, version: entry.version, license: entry.license, integrity: entry.integrity,
      dev: Boolean(entry.dev), optional: Boolean(entry.optional) };
  });
}

// Include the whole runtime lock set, even when tree shaking removes a module.
export async function runtimeNotices(directory = root) {
  const runtime = (await dependencies(directory)).filter((item) => !item.dev);
  const entries = await Promise.all(runtime.map(async ({path, name, version, license}) => {
    const dir = join(directory, path);
    const pkg = JSON.parse(await readFile(join(dir, 'package.json'), 'utf8'));
    if (pkg.version !== version || pkg.name !== name || !license?.trim() || pkg.license !== license) {
      throw new Error(`Dependency differs from package-lock.json: ${name}`);
    }
    const files = (await readdir(dir)).filter((f) => /^(?:licen[cs]e|notice)(?:\.(?:md|txt))?$/i.test(f)).sort();
    if (!files.some((file) => /^licen/i.test(file))) throw new Error(`Missing license for ${name}`);
    const texts = await Promise.all(files.map(async (file) => (await readFile(join(dir, file), 'utf8')).trim()));
    if (texts.some((value) => !value)) throw new Error(`Empty license or notice for ${name}`);
    return [`${name} ${version} (${license})`, ...texts].join('\n\n');
  }));
  return ['Encyclopedia Microsoftica · Third-party notices', ...entries].join('\n\n----------------------------------------------------------------\n\n').replaceAll('\r\n', '\n');
}

export function licenseNotices(): Plugin {
  return {
    name: 'runtime-notices',
    apply: 'build',
    async generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'THIRD-PARTY-NOTICES.txt', source: await runtimeNotices() });
    },
  };
}
