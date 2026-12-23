import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, readFile, readdir, rename, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { compileContentPack, ContentCompilationError } from '../../scripts/content/compiler.ts';
import { publishSnapshot, snapshot } from '../../scripts/content/publication.ts';
import { readStaticManifest, staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { diagnosticCodes, sha256Pattern } from '../../src/domain/content/index.ts';

const projectRoot = resolve(import.meta.dirname, '../..');
const canonicalInput = join(projectRoot, 'content/packs/file-open');
const temporaryRoots: string[] = [];
const fixedTime = '2026-12-16T12:00:00.000Z';

interface MutableFixtureRecord {
  [key: string]: unknown;
  id?: string;
  aliases?: string[];
  nextEventIds?: string[];
  nextStepIds?: string[];
  reviewState?: string;
  condition?: string;
  fromId?: string;
  toId?: string;
  projections?: string[];
  epistemicLabel?: string;
  locator?: string;
  url?: string;
  license?: Record<string, unknown>;
}

function recordAt(items: MutableFixtureRecord[], index = 0): MutableFixtureRecord {
  const record = items.at(index);
  if (!record) throw new Error(`Fixture record ${index} is missing.`);
  return record;
}

async function fixture(): Promise<{ input: string; output: string; root: string }> {
  const root = await mkdtemp(join(tmpdir(), 'microsoftica-content-'));
  temporaryRoots.push(root);
  const input = join(root, 'input');
  await cp(canonicalInput, input, { recursive: true });
  return { root, input, output: join(root, 'generated') };
}

async function mutateJson(input: string, file: string, mutate: (value: MutableFixtureRecord[]) => void): Promise<void> {
  const path = join(input, file);
  const value = JSON.parse(await readFile(path, 'utf8')) as MutableFixtureRecord[];
  mutate(value);
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

async function diagnosticCodesFromFailure(input: string, output: string): Promise<string[]> {
  try {
    await compileContentPack({ inputDir: input, outputDir: output, generatedAt: fixedTime });
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(ContentCompilationError);
    return (error as ContentCompilationError).diagnostics.map(({ code }) => code);
  }
}

afterEach(async () => {
  await Promise.all(temporaryRoots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

describe('canonical content compiler', () => {
  it('publishes the bounded evidence-bearing pack and complete release artifacts', async () => {
    const { input, output } = await fixture();
    const result = await compileContentPack({ inputDir: input, outputDir: output, generatedAt: fixedTime });

    expect(result.manifest.manifestType).toBe('ContentManifest@1');
    expect(result.manifest.digest).toMatch(sha256Pattern);
    expect(result.manifest.records.components).toHaveLength(13);
    expect(result.manifest.records.relationships.length).toBeLessThanOrEqual(30);
    expect(result.manifest.records.traceEvents.map(({ componentId }) => componentId)).toEqual([
      'component.application',
      'component.createfilew',
      'component.kernel32',
      'component.ntdll',
      'component.ntcreatefile',
      'component.system-service-boundary',
      'component.io-manager',
      'component.object-manager',
      'component.access-checks',
      'component.io-manager',
      'component.irp-mj-create',
      'component.file-system-driver',
      'component.device-stack',
      'component.completion',
      'component.application',
    ]);
    expect(result.manifest.records.workflows[0]?.exclusions.map(({ id }) => id)).toEqual([
      'exclusion.reparse',
      'exclusion.network',
      'exclusion.cache',
      'exclusion.filters',
      'exclusion.virtualization',
      'exclusion.async',
      'exclusion.create-overwrite',
      'exclusion.build-specific',
    ]);
    await expect(readFile(join(output, 'file-open.digest.txt'), 'utf8')).resolves.toBe(`${result.manifest.digest}\n`);
    await expect(readFile(join(output, 'file-open.search-index.json'), 'utf8')).resolves.toContain('claim.createfilew-contract');
    await expect(readFile(join(output, 'file-open.validation-report.json'), 'utf8')).resolves.toContain('"diagnostics":[]');
    await expect(readFile(join(output, 'file-open.coverage-report.json'), 'utf8')).resolves.toContain('"components":13');
  });

  it('is byte-deterministic for equivalent shuffled records and keys at a fixed boundary time', async () => {
    const first = await fixture();
    const second = await fixture();
    for (const file of ['sources.json', 'claims.json', 'components.json', 'relationships.json', 'trace-events.json']) {
      await mutateJson(second.input, file, (value) => value.reverse());
    }
    const firstResult = await compileContentPack({ inputDir: first.input, outputDir: first.output, generatedAt: fixedTime });
    const secondResult = await compileContentPack({ inputDir: second.input, outputDir: second.output, generatedAt: fixedTime });
    expect(secondResult.manifest.digest).toBe(firstResult.manifest.digest);
    for (const file of ['file-open.manifest.json', 'file-open.search-index.json', 'file-open.validation-report.json', 'file-open.coverage-report.json', 'file-open.digest.txt']) {
      expect(await readFile(join(second.output, file), 'utf8')).toBe(await readFile(join(first.output, file), 'utf8'));
    }
  });

  const malformedCases: Array<[string, string, (value: MutableFixtureRecord[]) => void, string]> = [
    ['sole stale evidence', 'sources.json', (items) => { recordAt(items).reviewState = 'qualified-stale'; }, diagnosticCodes.trustFieldMissing],
    ['duplicate language tabs', 'language-examples.json', (items) => { recordAt(items,1).title = String(recordAt(items).title).toLowerCase(); }, diagnosticCodes.schemaInvalid],
    ['duplicate compact titles', 'components.json', (items) => { recordAt(items,1).shortTitle = recordAt(items).shortTitle; }, diagnosticCodes.schemaInvalid],
    ['oversized condition', 'relationships.json', (items) => { recordAt(items).condition = `mode=${'a'.repeat(120)}`; }, diagnosticCodes.schemaInvalid],
    ['oversized family', 'components.json', (items) => { recordAt(items).applicability = { ...(recordAt(items).applicability as object),windowsFamilies:['a'.repeat(121)] }; }, diagnosticCodes.trustFieldMissing],
    ['trace-only relationship', 'relationships.json', (items) => { recordAt(items).projections = ['trace']; }, diagnosticCodes.projectionOrphan],
    ['anonymous copied source with a license', 'sources.json', (items) => {
      recordAt(items).license = { ...recordAt(items).license, mode:'copied', verified:true, url:'https://learn.microsoft.com/license' };
      delete recordAt(items).upstreamAsset;
    }, diagnosticCodes.assetLicenseIncomplete],
    ['copied example without upstream identity', 'language-examples.json', (items) => {
      recordAt(items).license = { ...recordAt(items).license, mode:'copied', verified:true, url:'https://learn.microsoft.com/license' };
    }, diagnosticCodes.assetLicenseIncomplete],
    ['future review', 'sources.json', (items) => { recordAt(items).reviewedAt = '2099-01-01'; }, diagnosticCodes.sourceReviewDue],
    ['revision after review', 'sources.json', (items) => { recordAt(items).updatedAt = '2026-12-16'; }, diagnosticCodes.sourceReviewDue],
    ['unavailable endpoint', 'relationships.json', (items) => { recordAt(items).applicability = { ...(recordAt(items).applicability as object),windowsFamilies:['Windows 98'] }; }, diagnosticCodes.projectionOrphan],
    ['orphaned code point', 'claims.json', (items) => { const item = items.find((c) => c.id === 'claim.access-token'); if (item) item.subjectId = 'component.application'; }, diagnosticCodes.projectionOrphan],
    ['bad trace root', 'workflows.json', (items) => { recordAt(items).rootEventId = 'trace.file-open.14-return'; }, diagnosticCodes.projectionOrphan],
    ['broken sequence', 'trace-events.json', (items) => { recordAt(items).nextEventIds = []; }, diagnosticCodes.projectionOrphan],
    ['wrong edge', 'trace-events.json', (items) => { recordAt(items).relationshipId = 'relationship.completion-application'; }, diagnosticCodes.projectionOrphan],
    ['unprojected endpoint', 'components.json', (items) => { recordAt(items).projections = ['trace']; }, diagnosticCodes.projectionOrphan],
    ['missing scenario boundary', 'workflows.json', (items) => { (recordAt(items).exclusions as unknown[]).pop(); }, diagnosticCodes.projectionOrphan],
    ['learning cycle', 'learning-steps.json', (items) => { recordAt(items, -1).nextStepIds = [String(recordAt(items).id)]; }, diagnosticCodes.workflowCycle],
    ['alias repeats locally', 'components.json', (items) => { recordAt(items).aliases = [' Api ', 'ＡＰＩ']; }, diagnosticCodes.aliasDuplicate],
    ['copied source', 'sources.json', (items) => { recordAt(items).license = { ...recordAt(items).license, mode: 'copied' }; }, diagnosticCodes.assetLicenseIncomplete],
    ['unsafe license', 'sources.json', (items) => { recordAt(items).license = { ...recordAt(items).license, url: 'javascript:1' }; }, diagnosticCodes.sourceUrlUnsupported],
    ['source with userinfo', 'sources.json', (items) => { recordAt(items).url = 'https://foo@learn.microsoft.com'; }, diagnosticCodes.sourceUrlUnsupported],
    ['blank locator', 'sources.json', (items) => { recordAt(items).locator = '   '; }, diagnosticCodes.sourceLocatorMissing],
    ['missing example', 'language-examples.json', (items) => { recordAt(items).file = '../input/pack.json'; }, diagnosticCodes.referenceBroken],
    ['withheld source', 'sources.json', (items) => { recordAt(items).reviewState = 'withheld'; }, diagnosticCodes.referenceBroken],
    ['local source-linked record', 'sources.json', (items) => { recordAt(items).reviewState = 'source-linked'; }, diagnosticCodes.referenceBroken],
    ['competing rules', 'relationships.json', (items) => { items.push({ ...recordAt(items), aliases: [], id: 'relationship.alternative' }); }, diagnosticCodes.conditionOverlap],
    ['missing ID', 'components.json', (items) => delete recordAt(items).id, diagnosticCodes.idMissing],
    ['invalid ID', 'components.json', (items) => { recordAt(items).id = 'Component.Invalid'; }, diagnosticCodes.idInvalid],
    ['duplicate ID', 'components.json', (items) => { recordAt(items, 1).id = recordAt(items).id; }, diagnosticCodes.idDuplicate],
    ['broken reference', 'relationships.json', (items) => { recordAt(items).fromId = 'component.missing'; }, diagnosticCodes.referenceBroken],
    ['prohibited cycle', 'trace-events.json', (items) => { recordAt(items, -1).nextEventIds = [String(recordAt(items).id)]; }, diagnosticCodes.workflowCycle],
    ['unreachable learning step', 'learning-steps.json', (items) => { recordAt(items).nextStepIds = []; }, diagnosticCodes.learningUnreachable],
    ['duplicate normalized alias', 'components.json', (items) => { recordAt(items, 1).aliases = [`  ${String(recordAt(items).aliases?.[0]).toUpperCase()}  `]; }, diagnosticCodes.aliasDuplicate],
    ['invalid condition', 'relationships.json', (items) => { recordAt(items).condition = 'scenario open existing'; }, diagnosticCodes.conditionInvalid],
    ['overlapping condition', 'relationships.json', (items) => { recordAt(items).condition = 'mode=read&mode=write'; }, diagnosticCodes.conditionOverlap],
    ['projection orphan', 'components.json', (items) => { recordAt(items).projections = []; }, diagnosticCodes.projectionOrphan],
    ['missing source locator', 'sources.json', (items) => delete recordAt(items).locator, diagnosticCodes.sourceLocatorMissing],
    ['missing trust field', 'components.json', (items) => delete recordAt(items).epistemicLabel, diagnosticCodes.trustFieldMissing],
    ['unsupported URL', 'sources.json', (items) => { recordAt(items).url = 'https://example.com/reference'; }, diagnosticCodes.sourceUrlUnsupported],
    ['incomplete copied license', 'language-examples.json', (items) => { recordAt(items).license = { mode: 'copied', name: 'Unknown', verified: false, usageNote: 'Copied without verified terms.' }; }, diagnosticCodes.assetLicenseIncomplete],
  ];

  it.each(malformedCases)('fails closed for %s with a stable diagnostic', async (_name, file, mutate, expectedCode) => {
    const { input, output } = await fixture();
    await mutateJson(input, file, mutate);
    expect(await diagnosticCodesFromFailure(input, output)).toContain(expectedCode);
  });

  it('excludes valid but ineligible records and reports the eligibility decision', async () => {
    const { input, output } = await fixture();
    await mutateJson(input, 'glossary-terms.json', (items) => {
      const term = items.find((item) => item.id === 'glossary.driver-stack');
      if (!term) throw new Error('Driver stack term missing from fixture.');
      term.reviewState = 'draft';
    });
    const result = await compileContentPack({ inputDir: input, outputDir: output, generatedAt: fixedTime });
    expect(result.diagnostics.map(({ code }) => code)).toContain(diagnosticCodes.recordIneligible);
    expect(result.manifest.records.glossaryTerms.map(({ id }) => id)).not.toContain('glossary.driver-stack');
    expect(JSON.stringify(result.manifest)).not.toContain('glossary.driver-stack');
    expect(await readFile(join(output, 'file-open.validation-report.json'), 'utf8')).toContain('glossary.driver-stack');
  });

  it('retains the last valid release after a failed candidate compilation', async () => {
    const { input, output } = await fixture();
    await compileContentPack({ inputDir: input, outputDir: output, generatedAt: fixedTime });
    const prior = await readFile(join(output, 'file-open.manifest.json'), 'utf8');
    await mutateJson(input, 'relationships.json', (items) => { recordAt(items).toId = 'component.missing'; });
    expect(await diagnosticCodesFromFailure(input, output)).toContain(diagnosticCodes.referenceBroken);
    expect(await readFile(join(output, 'file-open.manifest.json'), 'utf8')).toBe(prior);
  });
});

it('rejects a well-formed example that models a different operation from its peers', async () => {
  const { input, output } = await fixture();
  const path = join(input, 'examples/open-existing.c');
  const source = await readFile(path,'utf8');
  expect(source).toContain('notes.txt');
  await writeFile(path, source.replace('notes.txt','different.txt'));
  expect(await diagnosticCodesFromFailure(input, output)).toContain(diagnosticCodes.projectionOrphan);
});

it.each(['workflows.json','learning-steps.json','glossary-terms.json','language-examples.json'])(
  'requires a technical citation in %s even when a license record exists', async (file) => {
    const { input, output } = await fixture();
    await mutateJson(input, 'sources.json', (items) => {
      items.push({ ...recordAt(items), id:'source.license-only', title:'Fixture terms', aliases:[], evidenceRole:'license' });
    });
    await mutateJson(input, file, (items) => { recordAt(items).sourceIds = ['source.license-only']; });
    expect(await diagnosticCodesFromFailure(input, output)).toContain(diagnosticCodes.trustFieldMissing);
  });

it('preserves rollback backups and restores unrelated reports if one rollback action fails', async () => {
  const { input, output, root } = await fixture();
  const prior = { 'one.txt':'first', 'two.txt':'second', [snapshot]:'original' };
  await publishSnapshot(input, output, prior);
  const attempted: string[] = [];
  await expect(publishSnapshot(input, output, { 'one.txt':'1', 'two.txt':'2', [snapshot]:'release' },
    async (source, target) => {
      if (String(target).endsWith(snapshot)) throw new Error('promotion failed');
      await rename(source, target);
    }, async (source, target) => {
      attempted.push(String(target));
      if (String(target).endsWith('two.txt')) throw new Error('rollback failed');
      await rename(source, target);
    })).rejects.toThrow('Rollback incomplete');
  expect(attempted).toHaveLength(2);
  expect(await readFile(join(output,'one.txt'),'utf8')).toBe('first');
  expect(await readFile(join(output,snapshot),'utf8')).toBe('original');
  const staging = (await readdir(root)).find((file) => file.startsWith('generated.stage-'));
  expect(await readFile(join(root,staging ?? 'missing','two.txt.previous'),'utf8')).toBe('second');
});

async function artifacts(output: string): Promise<Record<string, string>> {
  const names = await readdir(output);
  return Object.fromEntries(await Promise.all(names.map(async (name) => [name, await readFile(join(output, name), 'utf8')])));
}

it('verifies all generated files, example hashes, real traversal, evidence and search coverage', async () => {
  if (staticContentManifest.status !== 'ready') throw new Error('Unexpected unavailable pack');
  const manifest = staticContentManifest.manifest;
  expect(Object.isFrozen(manifest.records.components[0]?.confidence)).toBe(true);
  expect(readStaticManifest({ ...manifest, digest: 'invalid' }).status).toBe('unavailable');
  expect(readStaticManifest({ ...manifest, generatedAt:'2027-01-01T00:00:00.000Z' }).status).toBe('unavailable');
  expect(readStaticManifest({ ...manifest, records: { ...manifest.records, claims: [] } }).status).toBe('unavailable');
  const { input, output } = await fixture();
  await compileContentPack({ inputDir: input, outputDir: output, generatedAt: manifest.generatedAt });
  expect(await artifacts(output)).toEqual(await artifacts(join(projectRoot, 'src/generated/content')));
  const { records, reports } = manifest;
  const path = records.workflows.find((workflow) => workflow.id === manifest.pack.entryWorkflowId);
  let cursor = path?.rootEventId;
  const ids = [];
  while (cursor && ids.length <= records.traceEvents.length) {
    ids.push(cursor);
    cursor = records.traceEvents.find((event) => event.id === cursor)?.nextEventIds[0];
  }
  expect(ids).toEqual(path?.eventIds);
  expect(ids).toEqual(records.traceEvents.map(({ id }) => id));
  expect(reports.coverage.counts).toEqual(Object.fromEntries(Object.entries(records).map(([k,v]) => [k,v.length])));
  expect(reports.coverage.sourceCoverage).toMatchObject({ components: records.components.length, claims: records.claims.length, relationships: records.relationships.length });
  expect(reports.coverage.exclusions).toEqual(path?.exclusions);
  expect(manifest.searchIndex.find(({ id }) => id === 'component.ntdll')?.tokens).toContain('dll');
});

it('keeps stable identity across time and line endings but hashes facts and example text', async () => {
  const { input, output } = await fixture();
  const compile = async (generatedAt?: string) => (await compileContentPack({ inputDir: input, outputDir: output, generatedAt })).manifest.digest;
  const original = await compile(fixedTime);
  const path = join(input, 'examples/open-existing.c');
  const text = await readFile(path, 'utf8');
  await writeFile(path, text.replace(/\r?\n/g, '\r\n'));
  expect(await compile()).toBe(original);
  await writeFile(path, `${text}\n`);
  const edited = await compile();
  expect(edited).not.toBe(original);
  await mutateJson(input, 'components.json', (items) => { recordAt(items).title = 'Edited title'; });
  expect(await compile()).not.toBe(edited);
  await expect(compile('bad timestamp')).rejects.toMatchObject({ diagnostics: [{ path: 'manifest.generatedAt' }] });
});

it('warns about reviews over a year old without silently deleting attributed evidence', async()=>{
  const {input,output} = await fixture();
  const first = await compileContentPack({inputDir:input, outputDir:output, generatedAt:fixedTime});
  const next = await compileContentPack({inputDir:input, outputDir:output, generatedAt:'2028-01-01T12:00:00.000Z'});
  expect(next.diagnostics.every((d)=>d.code===diagnosticCodes.sourceReviewDue && d.severity==='warning')).toBe(true);
  expect(next.diagnostics).toHaveLength(first.manifest.records.sources.length);
  expect(next.manifest.digest).toBe(first.manifest.digest);
  expect(next.manifest.reports.validation.sourceReviews).toEqual(first.manifest.reports.validation.sourceReviews);
});

it('reports stable warnings, retains qualified records and rejects malformed JSON from the CLI', async () => {
  const { input, output } = await fixture();
  const compile = () => compileContentPack({ inputDir: input, outputDir: output, generatedAt: fixedTime });
  await mutateJson(input, 'claims.json', (items) => {
    items.push(...['a','b'].map((suffix) => ({ ...recordAt(items), aliases: [], id: `claim.unused.${suffix}`, reviewState: 'draft' })));
    recordAt(items).reviewState = 'qualified-stale';
  });
  const { manifest } = await compile();
  expect(manifest.records.claims[0]?.reviewState).toBe('qualified-stale');
  expect(manifest.searchIndex.some(({id}) => id.startsWith('claim.unused'))).toBe(false);
  const before = await artifacts(output);
  await mutateJson(input, 'claims.json', (items) => items.reverse());
  await compile();
  expect(await artifacts(output)).toEqual(before);
  await writeFile(join(input, 'claims.json'), '{');
  const result = spawnSync(process.execPath, ['scripts/content/compile-content.ts'], {
    encoding: 'utf8', env: { ...process.env, MICROSOFTICA_CONTENT_INPUT: input, MICROSOFTICA_CONTENT_OUTPUT: output },
  });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('CONTENT_SCHEMA_INVALID claims.json');
  expect(await artifacts(output)).toEqual(before);
});

it('keeps the live snapshot available during a failed promotion and restores every report', async () => {
  const { input, output } = await fixture();
  await compileContentPack({ inputDir: input, outputDir: output });
  const before = await artifacts(output);
  const next = Object.fromEntries(Object.keys(before).map((name) => [name, 'new candidate']));
  await expect(publishSnapshot(input, output, next, async (source, target) => {
    expect(await readFile(join(output, snapshot), 'utf8')).toBe(before[snapshot]);
    if (String(target).endsWith(snapshot)) throw new Error('promotion failed');
    await rename(source, target);
  })).rejects.toThrow('promotion failed');
  expect(await artifacts(output)).toEqual(before);
  await expect(publishSnapshot(input, input, next)).rejects.toThrow('separate');
  await writeFile(join(output, 'user-file'), 'preserved');
  await expect(publishSnapshot(input, output, next)).rejects.toThrow('inventory');
  await expect(readFile(join(output, 'user-file'), 'utf8')).resolves.toBe('preserved');
});
