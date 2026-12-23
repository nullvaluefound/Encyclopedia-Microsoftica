import { expect,it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { curriculum,initialStudy } from '../../src/domain/learning.ts';
import { previewPath } from '../../src/domain/path-preview.ts';

it('uses sourced relationships local to each map and keeps editorial connections out of the trace',()=>{
  if(!('manifest' in staticContentManifest))throw new Error('Missing file-open pack');
  for(const atlas of [createAtlas(staticContentManifest.manifest),
    createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest)]){
    const {paths}=curriculum(atlas,initialStudy(atlas));
    let seen=0;
    for(const plan of paths){
      const stops=previewPath(atlas,plan);
      expect(stops).toHaveLength(plan.topics.length);
      for(const [i,stop] of stops.entries()){
        seen++;
        const slice=atlas.directory.slices.get(stop.member.id);
        expect(!!stop.transition).toBe(i!==stops.length-1);
        expect(stop.take.edge.sourceIds.length).toBeGreaterThan(0);
        expect([stop.take.start.id,stop.take.end.id]).toContain(stop.anchor);
        expect(stop.lesson.id).toBe(slice?.records.learningSteps[0]?.id);
        expect(!!stop.article).toBe(!!atlas.directory.catalog);
        for(const {edge,event,start,end} of stop.links){
          expect(event.relationshipId).toBe(edge.id);
          expect(slice?.records.relationships.some(item=>item.id===edge.id)).toBe(true);
          expect(edge.fromId).toBe(start.id);
          expect(edge.toId).toBe(end.id);
        }
      }
    }
    expect(seen).toBe(atlas.directory.slices.size);
  }
});
