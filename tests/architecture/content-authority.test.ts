import { readdirSync, readFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const projectRoot = resolve(import.meta.dirname, '../..');
const generatedRoot = join(projectRoot, 'src/generated/content');

function files(root: string): string[] {
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const path = join(root, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

describe('canonical content ownership', () => {
  it('keeps technical facts out of presentation and application source', () => {
    const forbiddenFacts = /\b(?:CreateFileW|NtCreateFile|IRP_MJ_CREATE)\b/;
    const violations = [join(projectRoot, 'src/ui'), join(projectRoot, 'src/application')].flatMap((root) =>
      files(root).filter((path) => ['.ts', '.tsx'].includes(extname(path)) && forbiddenFacts.test(readFileSync(path, 'utf8'))),
    );
    expect(violations).toEqual([]);
  });

  it('allows only compiler-owned immutable artifact formats in generated content', () => {
    expect(files(generatedRoot).map((path) => extname(path)).every((extension) => ['.json', '.txt'].includes(extension))).toBe(true);
    expect(files(generatedRoot).map((path) => path.slice(generatedRoot.length + 1).replaceAll('\\', '/')).sort()).toEqual([
      'file-open.coverage-report.json',
      'file-open.digest.txt',
      'file-open.manifest.json',
      'file-open.search-index.json',
      'file-open.validation-report.json',
    ]);
  });
});
