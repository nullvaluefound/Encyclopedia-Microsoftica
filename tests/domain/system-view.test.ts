import { expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { hashFor, parseHash } from '../../src/application/navigation.ts';
import { reduce, start } from '../../src/application/workbench.ts';
import { atlasFor, createAtlas } from '../../src/domain/atlas.ts';
import { scenes, storyEventId } from '../../src/domain/stories.ts';
import { fromPart, parts, stations, taskStop } from '../../src/domain/system-view.ts';

if(staticContentManifest.status!=='ready')throw Error('Missing original manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const directory=root.directory;
const {areas,topics,catalog}=stations(directory);

it('resolves all system shortcuts and every section to their own canonical area and topic',()=>{
  expect(stations(directory).topics).toBe(topics);
  expect(areas.size).toBe(parts.length);
  expect([...topics.keys()].sort()).toEqual([...directory.slices.keys()].map(id=>id.slice(9)).sort());
  for(const part of parts){
    const {topic,component}=fromPart(part);
    const path=atlasFor(root,'workflow.'+topic);
    expect(path.node(component)).toMatchObject({id:component,kind:'component'});
    expect(topics.get(topic)?.area.id).toBe(part.area);
    for(const section of areas.get(part.area)?.sections??[]){
      for(const id of section.topics){
        expect(topics.get(id)?.part).toBe(part);
        expect(topics.get(id)?.section).toBe(section);
      }
    }
  }
});

it('can enter the correct trace from every system task without changing another draft',()=>{
  const edited=reduce(root,start(root),{type:'edit',text:'private draft'});
  for(const story of catalog.stories){
    for(const scene of scenes(story)){
      const {event,place}=taskStop(directory,scene);
      expect(event.id).toBe(storyEventId(scene));
      expect(place.section.topics).toContain(scene.topic);
      const path=atlasFor(root,'workflow.'+scene.topic);
      const next=reduce(root,edited,{type:'topic',id:path.workflow.id,pane:'trace',selectedId:event.id});
      const context=next.study.context;
      expect(context.pane).toBe('trace');
      expect(context.selectedId).toBe(event.id);
      expect(context.graphId).toBe(event.componentId);
      expect(context.traceId).toBe(event.id);
      const hash=hashFor(root,context);
      expect(hash).not.toContain('draft');
      expect(parseHash(root,hash)).toMatchObject({ok:true,value:{traceId:event.id}});
      expect(reduce(root,next,{type:'topic',id:root.workflow.id}).draft).toBe('private draft');
    }
  }
});

it('rejects detached drawings, duplicate section topics and invalid story positions',()=>{
  const first=catalog.contents[0];
  const story=catalog.stories[0]?.start[0];
  if(!first||!story)throw Error('Missing area or task.');
  expect(()=>stations({...directory,catalog:{...catalog,contents:[...catalog.contents,first]}})).toThrow();
  expect(()=>stations({...directory,catalog:{...catalog,contents:catalog.contents.slice(1)}})).toThrow();
  const bad={...first,sections:first.sections.map(row=>({...row,topics:[...row.topics,...row.topics]}))};
  expect(()=>stations({...directory,catalog:{...catalog,contents:[bad,...catalog.contents.slice(1)]}})).toThrow();
  expect(()=>taskStop(directory,{...story,event:'absent'})).toThrow();
});
