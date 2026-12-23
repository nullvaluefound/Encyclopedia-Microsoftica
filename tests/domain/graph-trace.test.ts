import { expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { reduce, start } from '../../src/application/workbench.ts';
import { atlasFor, createAtlas, project } from '../../src/domain/atlas.ts';
import { graphLayout } from '../../src/domain/layout.ts';
import { CatalogSchema } from '../../src/domain/content/catalog-schema.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing file open manifest');
const root=createAtlas(staticContentManifest.manifest,CatalogSchema.parse(windowsCatalog),catalogIdentity.digest);
const graph=reduce(root,start(root),{type:'view',projection:'graph'});

it('centers the participant and draws every outgoing handoff when stepping through an expanded graph',()=>{
  for(const id of root.directory.slices.keys()){
    const path=atlasFor(root,id);
    let state=reduce(root,start(path),{type:'view',projection:'graph'});
    for(const [index,event] of path.events.entries()){
      state=reduce(root,state,{type:'step',index});
      const c=state.study.context;
      expect(c.graphId).toBe(event.componentId);
      expect(c.selectedId).toBe(event.componentId);
      expect(c.traceId).toBe(event.id);
      const view=project(path,c);
      expect(view.hidden || view.outside).toBe(false);
      if(!event.relationshipId)continue;
      const link=view.edges.find(e=>e.id===event.relationshipId);
      expect(link?.fromId).toBe(event.componentId);
      expect(link?.toId).toBe(path.events[index+1]?.componentId);
      expect(graphLayout(view.nodes,view.edges,c.graphId,636,186).direct.has(event.relationshipId)).toBe(true);
    }
  }
});

it('respects the current center under filters or collapse and resumes following when reopened',()=>{
  const before=graph.study.context;
  expect(before.graphId).not.toBe(root.events[0].componentId);
  for(const locked of [
    reduce(root,graph,{type:'expand'}),
    reduce(root,graph,{type:'filters',filters:{layer:root.node(before.graphId).layer}}),
  ]){
    const play=reduce(root,locked,{type:'play'});
    const next=reduce(root,play,{type:'step',index:1,timerKey:play.timerKey});
    expect(next.study.context.graphId).toBe(before.graphId);
    expect(next.study.context.expanded).toBe(locked.study.context.expanded);
    expect(next.study.context.filters).toEqual(locked.study.context.filters);
    expect(next.study.context.traceId).toBe(root.events[1].id);
    const open=reduce(root,next,locked.study.context.expanded?{type:'filters',filters:{}}:{type:'expand'});
    const resumed=reduce(root,open,{type:'play'});
    expect(resumed.study.context.graphId).toBe(root.events[1].componentId);
  }
});

it('pauses without drifting on a late tick or adding automatic steps to selection history',()=>{
  const first=reduce(root,graph,{type:'play'});
  const second=reduce(root,first,{type:'step',index:1,timerKey:first.timerKey});
  expect(second.study.context.graphId).toBe(root.events[1].componentId);
  expect(second.study.context.trail).toEqual(first.study.context.trail);
  const stopped=reduce(root,second,{type:'pause'});
  expect(reduce(root,stopped,{type:'step',index:2,timerKey:second.timerKey})).toBe(stopped);
});
