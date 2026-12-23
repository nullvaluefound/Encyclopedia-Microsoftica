import { createHash } from 'node:crypto';
import { checkObservations } from './observations.ts';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { openingCatalog } from '../../src/domain/content/opening.ts';
import { stableSerialize } from '../../src/domain/content/ordering.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { windowsCatalog as data } from '../../src/adapters/content/catalog-data.ts';

const root = resolve(import.meta.dirname, '../..');
if (staticContentManifest.status !== 'ready') throw new Error('The file-open manifest must be valid.');
const original = staticContentManifest.manifest;
const directory = createDirectory(original, data);
if(!directory.catalog || stableSerialize(directory.catalog)!==stableSerialize(data)) throw new Error('Use canonical catalog values.');
checkObservations(directory.catalog.listings);
const hash = (text:string) => 'sha256:'+createHash('sha256').update(text).digest('hex');
const digest = hash(stableSerialize(data));
const opening=openingCatalog(directory.catalog);
const openingDigest=hash(stableSerialize(opening));
createDirectory(original,opening,openingDigest);
const records = [...directory.index.values()];
const counts = Object.fromEntries([...new Set(records.map(x=>x.kind))].map(k=>[k,records.filter(x=>x.kind===k).length]));
const references = records.filter(x=>x.kind!=='source');
const reviewed = references.filter(item=>item.sourceIds.every(id=>directory.index.get(id)?.kind==='source') && item.sourceIds.length);
if(reviewed.length!==references.length) throw new Error('An atlas record lacks a reference.');
const date = new Date();
if (directory.catalog.reviewed > date.toISOString().slice(0,10)) throw new Error('Review dates must not be in the future.');
if (date.getTime()-Date.parse(directory.catalog.reviewed) >= 365*86400000) console.warn('Revisit the Windows catalog references.');
const report = {schema:1,version:directory.catalog.version,digest,openingDigest,counts,reviewed:directory.catalog.reviewed,
  articles:Object.keys(directory.catalog.articles).length,
  subjectAreas:directory.catalog.contents.length,
  sections:directory.catalog.contents.reduce((sum,area)=>sum+area.sections.length,0),
  learningPaths:directory.catalog.curriculum.length,
  programs:directory.catalog.programs.length,
  operations:directory.catalog.programs.reduce((sum,p)=>sum+p.calls.length,0),
  stories:directory.catalog.stories.length,
  scenes:directory.catalog.stories.reduce((sum,s)=>sum+s.start.length+s.paths.reduce((n,p)=>n+p.steps.length,0),0),
  infrastructure:{
    scenarios:directory.catalog.infrastructure.length,
    cases:directory.catalog.infrastructure.reduce((sum,s)=>sum+s.variants.length,0),
    steps:directory.catalog.infrastructure.reduce((sum,s)=>sum+s.variants.reduce((n,c)=>n+c.steps.length,0),0),
  },
  listings:directory.catalog.listings.length,
  sourceExamples:directory.catalog.listings.reduce((sum,row)=>sum+Object.keys(row.code).length,0),
  files:directory.catalog.files.length,
  fileAssociations:directory.catalog.files.reduce((sum,f)=>sum+f.uses.length,0),
  exercises:Object.keys(directory.catalog.practice).length,
  callGuides:Object.keys(directory.catalog.bindings).length,
  parameters:Object.values(directory.catalog.bindings).reduce((n,b)=>n+b.args.length,0),
  coverage:{sourced:reviewed.length,expected:references.length},
  paths: [...directory.slices.values()].map(s=>({id:s.id,components:s.records.components.length,links:s.records.relationships.length,
    events:s.records.traceEvents.length,checks:s.records.learningSteps.length,examples:s.records.languageExamples.length})),
};
const destination = resolve(root,'src/generated/windows');
await mkdir(destination,{recursive:true});
for(const [name,payload] of [['opening',opening],['catalog',report]] as const) {
  const temp = resolve(destination,name+'.'+String(process.pid)+'.tmp');
  await writeFile(temp,JSON.stringify(payload,null,2)+'\n',{flag:'wx'});
  await rename(temp,resolve(destination,name+'.json'));
}
console.log('Windows atlas',report.version,digest,counts,report.coverage,
  report.stories,'stories,',report.programs,'programs,',report.sourceExamples,'complete examples,',
  report.files,'files,',report.fileAssociations,'associations,',report.infrastructure.scenarios,'infrastructure scenarios');
