import { z } from '../validation.ts';

const run=z.strictObject({
  sha256:z.string().regex(/^[a-f0-9]{64}$/),
  testedAt:z.iso.datetime(),
});
const tool=z.string().trim().min(5).max(190);
const tools=z.strictObject({c:tool,csharp:tool,python:tool,powershell:tool,rust:tool});
const runs=z.strictObject({c:run,csharp:run,python:run,powershell:run,rust:run});

// The compiler binds each source file to its hash. Both the program text and
// the run metadata are covered by the catalog digest in the browser.
export const EvidenceSchema=z.strictObject({
  platform:z.literal('Windows x64'),
  build:z.string().regex(/^\d{1,3}\.\d{1,3}\.\d{4,6}(?:\.\d{1,6})?$/),
  tools,
  checks:z.record(z.string().regex(/^[a-z][a-z0-9-]{0,43}$/),z.strictObject({
    output:z.string().min(1).max(600),
    runs,
  })),
});
