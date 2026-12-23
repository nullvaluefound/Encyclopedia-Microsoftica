import { cp, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { ContentPack } from '../../src/domain/content/schemas.ts';
import { compileContentPack } from '../content/compiler.ts';

// This data is made only in an isolated performance build. It must never be
// copied back to the curated pack or the normal generated directory.
export async function createFixture() {
  const root = resolve(import.meta.dirname, '../..');
  await mkdir(join(root, '.tmp'), { recursive: true });
  const dir = await mkdtemp(join(root, '.tmp', 'measurement-'));
  const input = join(dir, 'fixture');
  const output = join(dir, 'generated');
  await cp(join(root, 'content/packs/file-open'), input, { recursive: true });
  const read = async (name: string) => JSON.parse(await readFile(join(input, name), 'utf8'));
  const components: ContentPack['components'] = await read('components.json');
  const claims: ContentPack['claims'] = await read('claims.json');
  const relationships: ContentPack['relationships'] = await read('relationships.json');
  const center = components.find((node) => node.id === 'component.createfilew');
  const origin = claims.find((claim) => claim.subjectId === center?.id);
  const template = relationships.find((edge) => edge.fromId === center?.id);
  const initialSize = [components.length, relationships.length];
  if (!center || !origin || !template || initialSize[0] !== 13 || initialSize[1] !== 14) {
    throw new Error('Review the test-only density fixture for the new teaching pack.');
  }
  const distant = components.filter(({ order }) => order >= 50);
  const attach = (fromId: string, toId: string, claimId: string) => {
    const number = relationships.length + 1;
    relationships.push({
      ...template, id: `relationship.benchmark.${number}`, fromId, toId, aliases: [],
      claimIds: [claimId], order: 1000 + number, label: `Benchmark link ${number}`,
      projections: ['graph', 'layer'], epistemicLabel: 'pedagogical',
    });
  };
  for (let i = 0; i < 7; i++) {
    const id = `component.benchmark.${i}`;
    const title = `Fixture ${i + 1}`;
    const claimId = `claim.benchmark.${i}`;
    const exemplar = components[[0, 3, 6, 9, 12, 4, 8][i] ?? 0];
    if (!exemplar) throw new Error('Missing representative layer.');
    components.push({
      ...exemplar, id, order: 200 + i, aliases: [], projections: ['graph', 'layer'], title, shortTitle: title,
      responsibility: 'Synthetic layout and interaction target for performance testing only.',
      epistemicLabel: 'pedagogical',
    });
    claims.push({
      ...origin, id: claimId, order: 500 + i, aliases: [], subjectId: id, epistemicLabel: 'pedagogical',
      statement: 'This node exercises the upper limit of the performance fixture.',
    });
    attach(center.id, id, claimId);
  }
  for (const [index, { id }] of distant.entries()) {
    attach(`component.benchmark.${index % 7}`, id, `claim.benchmark.${index % 7}`);
  }
  if (components.length !== 20 || relationships.length !== 30) throw new Error('Density is not 20/30.');
  for (const [name, records] of Object.entries({ claims, components, relationships })) {
    await writeFile(join(input, `${name}.json`), JSON.stringify(records));
  }
  const { manifest } = await compileContentPack({ inputDir: input, outputDir: output });
  return { dir, root, manifest, file: join(output, 'file-open.manifest.json'), outDir: join(dir, 'site') };
}
