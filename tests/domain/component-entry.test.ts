import { it, expect } from 'vitest';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { hashFor, parseHash } from '../../src/application/navigation.ts';
import { start, reduce } from '../../src/application/workbench.ts';
import { createAtlas, atlasFor } from '../../src/domain/atlas.ts';
import { restore } from '../../src/domain/learning.ts';
import { componentEntry, matchUses, validEntry } from '../../src/domain/component-entry.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing original manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);

it('gives every component an address and a sourced account of each appearance',()=>{
  for(const node of root.directory.index.values()){
    if(node.kind!=='component')continue;
    const hash='#/component/'+node.id;
    const route=parseHash(root,hash);
    if(!route.ok)throw new Error(hash);
    const active=reduce(root,start(root),{type:'location',route}).study.context;
    expect(active.entryId).toBe(node.id);
    expect(parseHash(root,hashFor(root,active))).toEqual(route);
    const entry=componentEntry(atlasFor(root,root.directory.members.get(active.traceId)?.[0]??''),node.id);
    expect(entry.uses.length).toBe(root.directory.members.get(node.id)?.length);
    expect(entry.neighbors).toBeGreaterThan(0);
    expect(entry.definitions.every(def=>def.sources.length>0)).toBe(true);
    for(const item of entry.uses){
      const atlas=atlasFor(root,item.topic);
      expect(item.node).toBe(atlas.node(node.id));
      expect(item.moments.map(m=>m.event)).toEqual(atlas.events.filter(e=>e.componentId===node.id));
      expect(item.links.map(l=>l.edge)).toEqual(atlas.related(node.id));
      expect(item.moments.length+item.links.length).toBeGreaterThan(0);
      expect(item.moments.every(m=>item.eventSources(m.event.sourceIds).length>0)).toBe(true);
      expect(item.links.every(l=>l.sources.length>0)).toBe(true);
      expect(validEntry(atlas,node.id)).toBe(true);
    }
  }
});

it('separates map-only appearances from trace visits and includes the return to the caller',()=>{
  const ntdll=componentEntry(root,'component.ntdll');
  expect(ntdll.current.topic).toBe('workflow.windows');
  expect(matchUses(ntdll.uses,'NTquerysystemtime','trace').map(item=>item.topic)).toContain('workflow.native');
  expect(matchUses(ntdll.uses,'NTquerysystemtime','map')).toHaveLength(0);
  expect(matchUses(ntdll.uses,'native wait','map').map(item=>item.topic)).toContain('workflow.native-wait');
  const caller=componentEntry(root,'component.application');
  expect(caller.uses.find(item=>item.topic==='workflow.file-open')?.moments.map(m=>m.step)).toEqual([1,15]);
});

it('pins a comparison while inspecting another record, preserving both in history and a validated snapshot',()=>{
  const base=reduce(root,start(root),{type:'navigate',route:'component'});
  const pair=reduce(root,base,{type:'compare-entry',topic:'workflow.file-open'});
  const edge=root.related('component.ntdll')[0];
  if(!edge)throw new Error('No link');
  const reading=reduce(root,pair,{type:'select',id:edge.id,sources:true});
  const hash=hashFor(root,reading.study.context);
  const parsed=parseHash(root,hash);
  if(!parsed.ok)throw new Error(hash);
  expect(parsed.value).toMatchObject({route:'component',entryId:'component.ntdll',compareId:'workflow.file-open',selectedId:edge.id,tab:'Sources'});
  const restored=reduce(root,start(root),{type:'location',route:parsed});
  expect(hashFor(root,restored.study.context)).toBe(hash);
  expect(reduce(root,restored,{type:'compare-entry',topic:'workflow.graphics'})).toBe(restored);
  const next=reduce(root,restored,{type:'navigate',route:'article'});
  expect('entryId'in next.study.context||'compareId'in next.study.context).toBe(false);
  expect(reduce(root,next,{type:'history',context:restored.study.context}).study.context).toEqual(restored.study.context);
  const input={schemaVersion:2,revision:1,packId:root.pack.packId,packVersion:root.pack.version,packDigest:root.manifest.digest,
    digest:root.directory.digest,catalogVersion:root.directory.catalog?.version,updatedAt:'2026-12-20T00:00:00Z',study:reading.study};
  expect(restore(root,input).ok).toBe(true);
  for(const changes of [{compareId:'workflow.graphics'},{compareId:'workflow.windows'},{entryId:edge.id},{route:'explore'}])
    expect(restore(root,{...input,study:{...reading.study,context:{...reading.study.context,...changes}}}).ok).toBe(false);
  const changed=restore(root,{...input,digest:'sha256:'+'1'.repeat(64),study:{...reading.study,
    context:{...reading.study.context,compareId:'workflow.retired'}}});
  expect(changed.ok&&changed.value.study.context.entryId).toBe('component.ntdll');
  expect(changed.ok&&changed.value.study.context.compareId).toBeUndefined();
});

it('rejects invalid topic pairs and prevents inspecting records outside the active topic',()=>{
  const entry='#/component/component.ntdll?';
  for(const input of [
    entry+'compare=workflow.windows',entry+'compare=workflow.graphics',entry+'compare=workflow.native&compare=workflow.file-open',
    entry+'inspect=workflow.file-open',entry+'workflow=workflow.graphics',entry+'part=1',
    '#/component/workflow.windows','#/api/workflow.windows?compare=workflow.file-open','#/article/workflow.windows?inspect=component.ntdll',
  ])expect(parseHash(root,input).ok).toBe(false);
});
