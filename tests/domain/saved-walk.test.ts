import { expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { reduce,start } from '../../src/application/workbench.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { connections } from '../../src/domain/connections.ts';
import { type Envelope, type Study, canWrite, exportStudy, readImport, libraryBytes, fitsLibrary, maxImportBytes } from '../../src/domain/learning.ts';
import { canRelink, library, savedCounts, findSaved } from '../../src/domain/library.ts';
import { findWalk, nextWalkKey, resolveWalk, walkOf, walkSchema, type Walk } from '../../src/domain/saved-walk.ts';
import { buildGuide,guideText } from '../../src/domain/study-guide.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing file-open manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const graph=connections(root.directory,'workflow.windows');
const previous=start(root);
function transfer(study:Study){
  const envelope:Envelope={
    schemaVersion:2,catalogVersion:root.directory.catalog?.version,revision:57,packId:root.pack.packId,
    packVersion:root.pack.version,packDigest:root.manifest.digest,digest:catalogIdentity.digest,
    updatedAt:'2026-12-22T00:00:00.000Z',study,
  };
  return readImport(root,exportStudy(envelope));
}
const saved=(from:string,to:string,forward=false)=>{
  const hops=graph.from(from,forward).get(to);
  const walk=hops&&walkOf(hops);
  if(!hops||!walk)throw Error(from+' to '+to);
  const state=reduce(root,previous,{type:'save-route',walk});
  return {hops,walk,state};
};
const long=saved('component.wsl-name','component.session-init',true);
const mixed=saved('component.ps-identity','component.prop-clear');
const note='Context from a manual review';

it('round-trips the longest forward and cross-topic walks, including every reverse link and its published metadata',()=>{
  expect(long.hops.length).toBe(42);
  expect(mixed.hops.some(hop=>hop.reverse)).toBe(true);
  const state=reduce(root,long.state,{type:'save-route',walk:mixed.walk});
  const items=state.study.artifacts;
  const loaded=transfer(state.study);
  if(!loaded.ok)throw Error(loaded.error);
  expect(loaded.value.study).toEqual(state.study);
  expect(state.study.context).toBe(previous.study.context);
  expect(state.study.attempts).toBe(previous.study.attempts);
  expect(loaded.migrated).toBe(false);
  expect(Object.keys(items)).toEqual(['route.1','route.2']);
  expect(libraryBytes(items)).toBe(Buffer.byteLength(JSON.stringify(items))+1);
  for(const {walk,hops} of [long,mixed]){
    const key=findWalk(items,walk);
    if(!key)throw Error('Missing identity');
    const item=loaded.value.study.artifacts[key];
    if(!item?.walk)throw Error('No route');
    const restored=resolveWalk(root.directory,item.walk);
    expect(restored?.hops).toEqual(hops);
    expect(restored?.topics).toEqual([...new Set(hops.map(hop=>hop.topicId))]);
    expect(reduce(root,state,{type:'save-route',walk})).toBe(state);
    expect(reduce(root,state,{type:'remove-orphan',id:key})).toBe(state);
    expect(reduce(root,state,{type:'relink',id:key,destination:'component.ntdll'})).toBe(state);
    expect(canRelink(root,items,key,'component.ntdll')).toBe(false);
  }
  const left=reduce(root,state,{type:'remove-route',id:'route.1'});
  expect(nextWalkKey(left.study.artifacts)).toBe('route.1');
  expect(library(root,left.study.artifacts).entries).toHaveLength(1);
  expect(findWalk(left.study.artifacts,mixed.walk)).toBe('route.2');
  expect(reduce(root,previous,{type:'remove-route',id:'route.1'})).toBe(previous);
});

it('reconstructs all links with the same origin, destination and direction in either reading order',()=>{
  let count=0;
  for(const node of graph.sorted){
    for(const hop of graph.around(node.id)){
      const walk=walkOf([hop]);
      if(!walk)throw Error(hop.edge.id);
      const restored=resolveWalk(root.directory,walk);
      const first=restored?.first;
      if(first?.edge!==hop.edge||first.origin!==hop.origin||first.destination!==hop.destination
        ||first.reverse!==hop.reverse||first.topicId!==hop.topicId)throw Error(hop.edge.id);
      count++;
    }
  }
  expect(count).toBe(root.directory.allEdges.length*2);
});

it('searches intermediate components, counts the route once per path, and cites the exact edges when printing',()=>{
  const state=reduce(root,mixed.state,{type:'route-note',id:'route.1',note});
  const items=state.study.artifacts;
  const entry=library(root,items).entries[0];
  if(!entry?.route)throw Error('Expected a route');
  expect(entry.type).toBe('Study routes');
  const nickname=mixed.hops[3]?.destination.title;
  expect(entry.members.length).toBeGreaterThan(1);
  const scope={ids:entry.members.slice(1),title:'Partial path'};
  expect(savedCounts(root,items,scope)).toEqual({bookmarks:1,notes:1,total:1});
  const data=library(root,items,scope);
  expect(findSaved(data,'notes',nickname+' manual','Study routes',scope.ids[0]??'',true)).toHaveLength(1);
  const options={language:'rust' as const,examples:true,checks:true,answers:true,notes:false};
  const guide=buildGuide(root,items,{ids:['route.1'],title:'Test'},options);
  const brief=guideText(guide);
  expect(brief).not.toContain(note);
  expect(guide.checks).toHaveLength(0);
  const sheet=guide.sheets[0];
  expect(sheet?.routeLinks).toHaveLength(mixed.hops.length);
  expect(sheet?.code).toBeUndefined();
  for(const [i,{edge,reverse}] of mixed.hops.entries()){
    const item=sheet?.routeLinks?.[i];
    if(!item)throw Error(edge.id);
    expect(item.arrow).toBe(root.node(edge.fromId).title+' → '+root.node(edge.toId).title);
    expect(item.text).toContain(reverse?'Reverse':'Forward');
    expect(item.refs.map(index=>guide.sources[index-1]?.id)).toEqual([...new Set(edge.sourceIds)]);
  }
  expect(guideText(buildGuide(root,items,{ids:['route.1'],title:'Test'},{...options,notes:true}))).toContain(note);
  expect(reduce(root,state,{type:'route-note',id:'route.1',note:'a'.repeat(2001)})).toBe(state);
});

it('isolates a retired or redirected link and preserves only the note and bookmark on explicit relink',()=>{
  const source=structuredClone(mixed.walk);
  const first=source.links[0];
  if(!first)throw Error('Missing first link');
  first[2]=!first[2];
  for(const walk of [source,{...source,links:[['relationship.former-link','component.retired',false]]} as Walk]){
    expect(resolveWalk(root.directory,walk)).toBeUndefined();
    expect(reduce(root,previous,{type:'save-route',walk})).toBe(previous);
    const incoming={...previous.study,artifacts:{'route.1':{walk,note,bookmark:true,fallback:walk.origin}}};
    const result=transfer(incoming);
    if(!result.ok)throw Error(result.error);
    const study=result.value.study;
    const entry=library(root,study.artifacts).entries[0];
    expect(entry?.type).toBe('Former items');
    expect(entry?.route).toBeUndefined();
    expect(canRelink(root,study.artifacts,'route.1','component.ntdll')).toBe(true);
    const out=reduce(root,start(root,study),{type:'relink',id:'route.1',destination:'component.ntdll'});
    expect(out.study.artifacts).toEqual({'component.ntdll':{bookmark:true,note,fallback:'component.ntdll'}});
    expect(transfer(out.study).ok).toBe(true);
  }
});

it('rejects extra fields, cycles, wrong anchor kinds and attempts to exceed the shared backup budget',()=>{
  const {walk,state}=long;
  const item=state.study.artifacts['route.1'];
  if(!item)throw Error('Missing route');
  const input=(id:string,value:typeof item)=>transfer({...state.study,artifacts:{[id]:value}}).ok;
  expect(input('route.0',item)).toBe(false);
  expect(input('component.ntdll',item)).toBe(false);
  expect(input('route.1',{...item,bookmark:false,note})).toBe(false);
  expect(input('route.1',{...item,fallback:null})).toBe(false);
  for(const invalid of [{...walk,query:'private'}, {...walk,origin:'workflow.windows'},
    {...walk,links:[...walk.links,...walk.links]}, {...walk,links:[]},
    {...walk,links:[walk.links[0],walk.links[0]]}]){
    expect(walkSchema.safeParse(invalid).success).toBe(false);
  }
  const many:Study['artifacts']={};
  const links=Array.from({length:64},(_,i)=>['relationship.'+'b'.repeat(99)+i,'component.'+'a'.repeat(104)+i,false] as [string,string,boolean]);
  const large={...item,walk:{origin:walk.origin,links},note:'a'.repeat(2000)};
  for(let i=1;i<=80;i++)many['route.'+i]=large;
  expect(libraryBytes(many)).toBe(Buffer.byteLength(JSON.stringify(many))+1);
  expect(libraryBytes(many)).toBeGreaterThan(maxImportBytes);
  expect(fitsLibrary(root,many)).toBe(false);
  expect(canWrite(root,many,'route.1','')).toBe(false);
});
