import { expect,it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createAtlas, atlasFor } from '../../src/domain/atlas.ts';
import { readingPath } from '../../src/domain/reading-path.ts';

it('places every article event once in trace order and joins only actual handoffs',()=>{
  if(staticContentManifest.status!=='ready')throw Error('Missing manifest');
  const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
  const issues:string[]=[];
  let steps=0;
  for(const id of root.directory.slices.keys()){
    const topic=atlasFor(root,id);
    for(const size of [0,153,240,328,448,680,920]){
      const {points,links,width,height,lanes}=readingPath(topic,size);
      if(points.length!==topic.events.length || links.length!==points.length-1)issues.push(id+' length');
      points.forEach(({node,x,y},i)=>{
        const event=topic.events[i];
        const later=points[i+1];
        if(!event||event.componentId!==node.id||!lanes.includes(node.layer))issues.push(id+' node');
        const edge=event?.relationshipId?topic.edge(event.relationshipId):null;
        if(later?(edge?.fromId!==node.id||edge?.toId!==later.node.id):!!edge)issues.push(id+' order');
        const line=links[i];
        if(later&&(!line||line.x<=x||line.x>=later.x||!Number.isFinite(line.angle)||later.x-x<44))issues.push(id+' link');
        if(x<22||y<22||width-x<22||height-y<22)issues.push(id+' clipped');
      });
    }
    steps+=topic.events.length;
  }
  expect(steps).toBeGreaterThan(2400);
  expect(issues).toEqual([]);
});
