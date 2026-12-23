import { mkdir,writeFile } from 'node:fs/promises';
import { setTimeout as wait } from 'node:timers/promises';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { windowsCatalog } from '../../src/adapters/content/catalog-data.ts';
import { createDirectory } from '../../src/domain/content/catalog.ts';
import { checkPage, flags, listingReferences } from './references.ts';

const live=process.argv.includes('--online');
if(staticContentManifest.status!=='ready')throw Error('Compile the file-open pack first.');
const {index,members,catalog}=createDirectory(staticContentManifest.manifest,windowsCatalog);
const sources=[...index.values()].filter(item=>item.kind==='source');
const urls=[...new Set(sources.map(s=>s.url))];
const today=new Date().toISOString().slice(0,10);
const observations=new Map<string,Awaited<ReturnType<typeof checkPage>>>();
if(live){
  const queue=urls.values();
  async function check(){
    for(const url of queue){
      observations.set(url,await checkPage(url));
      const done=observations.size;
      if(done%100===0)console.log('Checked',done,'of',urls.length);
      await wait(300);
    }
  }
  await Promise.all([check(),check(),check()]);
}
const citations=new Map<string,number>();
for(const item of index.values()){
  if(item.kind==='source')continue;
  for(const id of item.sourceIds)citations.set(id,(citations.get(id)??0)+1);
}
const examples=listingReferences(catalog?.listings??[]);
const reports=sources.map(s=>{
  const web=observations.get(s.url);
  const issues=flags(s,today,web);
  const topics=members.get(s.id)??[];
  const count=citations.get(s.id)??0;
  const calls=(catalog?.programs??[]).flatMap(program=>program.calls.filter(call=>
    call.sources.some(key=>'source.atlas.'+key===s.id)).map(call=>program.id+'.'+call.op));
  const files=(catalog?.files??[]).filter(file=>file.sources.some(key=>'source.atlas.'+key===s.id)
    ||file.uses.some(use=>'source.atlas.'+use.source===s.id)).map(file=>file.name);
  const listings=examples.get(s.id)??[];
  if(!count&&!calls.length&&!files.length&&!listings.length)issues.push('uncited');
  return {id:s.id,url:s.url,reviewState:s.reviewState,checked:s.reviewedAt,updated:s.updatedAt,issues,count,topics,calls,files,listings,web};
});
const due=reports.filter(s=>s.issues.length);
const totals={today,live,references:reports.length,unique:urls.length,withDates:reports.filter(s=>s.updated).length,
  sourceLinked:reports.filter(s=>s.reviewState==='source-linked').length,
  packVerified:reports.filter(s=>s.reviewState==='verified').length,listingSources:examples.size,
  listingOnly:reports.filter(s=>s.listings.length&&!s.count&&!s.calls.length&&!s.files.length).length,attention:due.length};
await mkdir('.tmp',{recursive:true});
const path=live?'.tmp/online-references.json':'.tmp/references.json';
await writeFile(path,JSON.stringify({totals,reports},null,2)+'\n');
console.log(totals,path);
if(due.length){
  console.warn('Review the marked references. The audit leaves the recorded evidence and dates intact.');
  process.exitCode=1;
}
