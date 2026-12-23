import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { simulate } from '../../src/domain/simulation/engine.ts';
import { mappedText, recognize } from '../../src/domain/simulation/recognizer.ts';

if (staticContentManifest.status !== 'ready') throw new Error('Rebuild the reviewed pack.');
const { records, examples, digest, pack } = staticContentManifest.manifest;
const model = { version: pack.version, digest, eventIds: records.workflows[0].eventIds };
const variants = ['a', 'report_v2', 'Quarter-1', 'X'.repeat(40)];
const badPaths = [
  '', '..', '/outside.txt', 'C:/Atlas/../outside.txt', 'C:/Atlas/sub/dir.txt', 'C:/Other/report.txt',
  'C:/Atlas/CON.txt', 'C:/Atlas/prn.txt', 'C:/Atlas/AUX.txt', 'C:/Atlas/LpT1.txt', 'C:/Atlas/COM9.txt',
  'C:/Atlas/file.txt:stream', 'C:/Atlas/file.txt.', 'C:/Atlas/file.txt ', 'C:/Atlas/1.txt',
  'C:/Atlas/notes\u202e.txt', 'C:/Atlas/notes\u0000.txt', 'C:/Atlas/notes\u200B.txt', 'C:/Atlas/odd name.txt',
  `C:/Atlas/${'x'.repeat(41)}.txt`, '//network/file.txt', 'https://example.invalid/name.txt',
];
const markers = [';', '!', '0', '"', '@', 'Z', '#', '\u0000', '\u200D', '\n'];

describe('closed grammar, five adapters', () => {
  it('round-trips every pair of reviewed languages with distinct paths and sharing', () => {
    for (const first of records.languageExamples) {
      const base = recognize(first.language, examples[first.id]);
      if (!base.ok) throw new Error(first.id);
      for (const name of variants) for (const share of ['read','none'] as const) {
        const ir = { ...base.value, path: `C:/Atlas/${name}.txt`, share };
        const from = mappedText(first.language, examples[first.id], ir);
        if (!from) throw new Error('Lost an allowed edit.');
        const a = simulate(first.language, from, model);
        if (!a.ok || !a.value.outcome) throw new Error('No result for mapped form.');
        for (const second of records.languageExamples) {
          const dest = mappedText(second.language, examples[second.id], a.value.ir);
          if (!dest) throw new Error(second.id);
          const b = simulate(second.language, dest, model);
          if (!b.ok) throw new Error(second.id);
          expect(b.value.ir).toEqual(ir);
          expect(b.value.outcome).toEqual(a.value.outcome);
          expect(mappedText(first.language, examples[first.id], b.value.ir)).toBe(from);
        }
      }
    }
  });
  for (const example of records.languageExamples) {
    const lang = example.language;
    const original = examples[example.id];
    it(`refuses unsupported locations and incomplete forms in ${lang}`, () => {
      for (const path of badPaths) {
        const result = simulate(lang, original.replace('C:/Atlas/notes.txt', () => path), model);
        if (result.ok || 'value' in result) throw new Error(`Unexpected accepted location in ${lang}`);
      }
      for (let length = 0; length < original.trimEnd().length; length++) {
        const partial = recognize(lang, original.slice(0,length));
        if (partial.ok) throw new Error(`Accepted a partial ${lang} form at position ${length}`);
      }
    });

    it(`preserves bounds, determinism and mapping for arbitrary token insertions in ${lang}`, () => {
      // Deterministic mutation corpus. Rejected strings must never yield a partial IR.
      for (let i = 0; i <= original.length; i += 2) for (const mark of markers) {
        const modified = original.slice(0,i) + mark + original.slice(i);
        const result = simulate(lang, modified, model);
        if (!result.ok) {
          const {start, end, line, column} = result.error;
          if ('value' in result || start < 0 || end < start || end > modified.length || line < 1 || column < 1) {
            throw new Error(`Invalid diagnostic bounds at position ${i}`);
          }
          continue;
        }
        const {ir, outcome, ranges} = result.value;
        const rebuilt = mappedText(lang, original, ir);
        if (!rebuilt || !outcome || !/^C:\/Atlas\/[a-z][a-z0-9_-]{0,39}\.txt$/i.test(ir.path)) {
          throw new Error(`Accepted unsupported form at position ${i}`);
        }
        const again = simulate(lang, rebuilt, model);
        if (!again.ok || again.value.outcome?.key !== outcome.key || modified.slice(ranges.path.start, ranges.path.end) !== `"${ir.path}"`) {
          throw new Error(`A normalized form changed meaning at position ${i}`);
        }
      }
    });
  }
});
