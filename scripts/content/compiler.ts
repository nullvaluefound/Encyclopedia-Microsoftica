import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { publishSnapshot } from './publication.ts';
import { examplesAgree } from '../../src/domain/simulation/recognizer.ts';
import {
  buildSearchIndex,
  ContentManifestSchema,
  diagnostic,
  diagnosticCodes,
  filterPublicationEligible,
  orderContentPack,
  stableSerialize,
  validateContentPack,
  type ContentDiagnostic,
  type ContentManifest,
  type ContentPack,
} from '../../src/domain/content/index.ts';

const recordFiles = {
  sources: 'sources.json',
  claims: 'claims.json',
  components: 'components.json',
  relationships: 'relationships.json',
  workflows: 'workflows.json',
  traceEvents: 'trace-events.json',
  languageExamples: 'language-examples.json',
  learningSteps: 'learning-steps.json',
  glossaryTerms: 'glossary-terms.json',
} as const;

export class ContentCompilationError extends Error {
  readonly diagnostics: ContentDiagnostic[];

  constructor(diagnostics: ContentDiagnostic[]) {
    super(`Content compilation failed with ${diagnostics.filter(({ severity }) => severity === 'error').length} error(s).`);
    this.name = 'ContentCompilationError';
    this.diagnostics = diagnostics;
  }
}

export interface CompileOptions {
  inputDir: string;
  outputDir: string;
  generatedAt?: string;
}

export interface CompileResult {
  manifest: ContentManifest;
  diagnostics: ContentDiagnostic[];
  outputDir: string;
}

async function readText(path: string) {
  if (!(await lstat(path)).isFile()) throw new Error('Expected a regular file.');
  return new TextDecoder('utf-8', { fatal: true }).decode(await readFile(path)).replace(/\r\n?/g, '\n').normalize('NFC');
}

async function readJson(path: string): Promise<unknown> {
  try {
    return JSON.parse(await readText(path)) as unknown;
  } catch {
    throw new ContentCompilationError([diagnostic(diagnosticCodes.schemaInvalid, basename(path), 'Provide a readable, well-formed UTF-8 JSON file.')]);
  }
}

async function readCandidate(inputDir: string): Promise<unknown> {
  const result: Record<string, unknown> = { pack: await readJson(join(inputDir, 'pack.json')) };
  for (const [key, file] of Object.entries(recordFiles)) result[key] = await readJson(join(inputDir, file));
  return result;
}

async function loadExamples(pack: ContentPack, inputDir: string): Promise<Record<string, string>> {
  const examples: Record<string, string> = {};
  for (const example of pack.languageExamples) {
    try {
      if (!/^examples\/[a-z0-9-]+\.[a-z0-9]+$/.test(example.file)
          || !(await lstat(join(inputDir, 'examples'))).isDirectory()) throw new Error('Invalid example path.');
      const source = await readText(join(inputDir, example.file));
      if (!source.trim() || Buffer.byteLength(source) > 16384) throw new Error('Invalid example size.');
      examples[example.id] = source;
    } catch {
      throw new ContentCompilationError([diagnostic(diagnosticCodes.referenceBroken, `${example.id}.file`, 'Provide a regular, nonempty UTF-8 file under examples/ (16 KiB maximum).')]);
    }
  }
  return examples;
}

function jsonLine(value: unknown): string {
  return `${stableSerialize(value)}\n`;
}

export async function compileContentPack(options: CompileOptions): Promise<CompileResult> {
  const candidate = await readCandidate(options.inputDir);
  const initial = validateContentPack(candidate);
  const initialErrors = initial.diagnostics.filter(({ severity }) => severity === 'error');
  if (!initial.pack || initialErrors.length > 0) throw new ContentCompilationError(initial.diagnostics);

  const eligible = filterPublicationEligible(initial.pack);
  const publication = validateContentPack(eligible);
  const publicationErrors = publication.diagnostics.filter(({ severity }) => severity === 'error');
  if (!publication.pack || publicationErrors.length > 0) {
    throw new ContentCompilationError([...initial.diagnostics, ...publication.diagnostics]);
  }
  const ordered = orderContentPack(publication.pack);
  const examples = await loadExamples(ordered, options.inputDir);
  if (!examplesAgree(examples, ordered.languageExamples)) {
    throw new ContentCompilationError([diagnostic(diagnosticCodes.projectionOrphan, 'languageExamples', 'Use reviewed language forms that describe the same local read and share parameters.')]);
  }
  const canonicalPayload = stableSerialize(ordered);
  const digest = `sha256:${createHash('sha256').update(canonicalPayload).update('\n--examples--\n').update(stableSerialize(examples)).digest('hex')}`;
  const generatedAt = options.generatedAt ?? new Date().toISOString();
  const { pack, ...records } = ordered;
  const sourceReviews = records.sources.map((source) => ({
    id: source.id, reviewedAt: source.reviewedAt, state:source.reviewState,
    // This identifies the reviewed citation, never the remote page contents.
    citationDigest: `sha256:${createHash('sha256').update(stableSerialize(source)).digest('hex')}`,
  }));
  for (const source of sourceReviews) {
    if (source.reviewedAt > generatedAt.slice(0,10) && Number.isFinite(Date.parse(generatedAt))) {
      throw new ContentCompilationError([diagnostic(diagnosticCodes.sourceReviewDue, `${source.id}.reviewedAt`, 'The review date is after this build.')]);
    }
    if (source.state === 'qualified-stale' || Date.parse(generatedAt) - Date.parse(source.reviewedAt) >= 365*86400000) {
      initial.diagnostics.push(diagnostic(diagnosticCodes.sourceReviewDue, `${source.id}.reviewedAt`,
        'Revisit the recorded locator and confirm its applicability with a reviewer.', 'warning'));
    }
  }
  const searchIndex = { schemaVersion: 1, packId: pack.packId, packVersion: pack.version, digest, records: buildSearchIndex(ordered) };
  const validationReport = {
    schemaVersion: 1,
    packId: pack.packId,
    packVersion: pack.version,
    generatedAt,
    digest,
    diagnostics: initial.diagnostics,
    sourceReviews,
  };
  const coverageReport = {
    schemaVersion: 1,
    packId: pack.packId,
    packVersion: pack.version,
    generatedAt,
    digest,
    counts: Object.fromEntries(Object.keys(recordFiles).map((key) => [key, ordered[key as keyof typeof recordFiles].length])),
    sourceCoverage: {
      claims: ordered.claims.filter(({ sourceIds }) => sourceIds.length > 0).length,
      relationships: ordered.relationships.filter(({ sourceIds }) => sourceIds.length > 0).length,
      components: ordered.components.filter(({ sourceIds }) => sourceIds.length > 0).length,
      traceEvents: ordered.traceEvents.filter(({ sourceIds }) => sourceIds.length > 0).length,
    },
    exclusions: ordered.workflows.flatMap(({ exclusions }) => exclusions),
  };

  const manifest: ContentManifest = {
    manifestType: 'ContentManifest@1',
    schemaVersion: 1,
    generatedAt,
    digest,
    pack,
    records,
    examples,
    searchIndex: searchIndex.records,
    reports: {
      validation: { ...validationReport, diagnostics: initial.diagnostics.filter((item) => item.code !== diagnosticCodes.recordIneligible) },
      coverage: coverageReport,
    },
  };
  const final = ContentManifestSchema.safeParse(manifest);
  if (!final.success) throw new ContentCompilationError(final.error.issues.map((issue) =>
    diagnostic(diagnosticCodes.schemaInvalid, `manifest.${issue.path.join('.')}`, issue.message)));
  await publishSnapshot(options.inputDir, options.outputDir, {
    'file-open.manifest.json': jsonLine(manifest),
    'file-open.search-index.json': jsonLine(searchIndex),
    'file-open.validation-report.json': jsonLine(validationReport),
    'file-open.coverage-report.json': jsonLine(coverageReport),
    'file-open.digest.txt': `${digest}\n`,
  });
  return { manifest, diagnostics: initial.diagnostics, outputDir: options.outputDir };
}
