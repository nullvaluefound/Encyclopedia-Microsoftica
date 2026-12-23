import { describe, it, expect } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { navigationMode } from '../../src/application/navigation.ts';
import { start, reduce } from '../../src/application/workbench.ts';
import { createAtlas, project } from '../../src/domain/atlas.ts';
import { CanonicalIdSchema, VersionSchema } from '../../src/domain/content/schemas.ts';
import { graphLayout, layerLayout } from '../../src/domain/layout.ts';
import { initialStudy, maxRevision, restore } from '../../src/domain/learning.ts';
import { recognize } from '../../src/domain/simulation/recognizer.ts';

if (staticContentManifest.status !== 'ready') throw Error('Expected verified content.');
const atlas = createAtlas(staticContentManifest.manifest);
const study = initialStudy(atlas);
const envelope = {
  schemaVersion:1, revision:3, packId:atlas.pack.packId, packVersion:atlas.pack.version,
  digest:atlas.manifest.digest, updatedAt:'2026-12-15T12:00:00.000Z', study,
};

describe('integrated learning contracts', () => {
  it('uses numeric version order and protects newer same-major data before parsing its study', () => {
    const digest = `sha256:${'0'.repeat(64)}`;
    const current = { ...atlas, pack:{...atlas.pack,version:'1.9.12'} };
    for (const packVersion of ['1.10.0','1.9.13','1.100000000000000000000.0']) {
      expect(restore(current,{...envelope,digest,packVersion,study:{future:'new'}})).toEqual({ok:false,error:'newer'});
    }
    expect(restore(current,{...envelope,digest,packVersion:'1.9.9'})).toMatchObject({ok:true,migrated:true});
    expect(restore(current,{...envelope,digest,packVersion:'0.9.9'})).toEqual({ok:false,error:'incompatible'});
    expect(restore(atlas,{...envelope,revision:maxRevision}).ok).toBe(true);
    expect(restore(atlas,{...envelope,revision:maxRevision+1}).ok).toBe(false);
    expect(VersionSchema.safeParse(`1.${'2'.repeat(30)}.3`).success).toBe(false);
    for (const id of ['pack','1.pack',`pack.${'a'.repeat(117)}`]) expect(CanonicalIdSchema.safeParse(id).success).toBe(false);
  });
  it('rejects broken pane pairs and empty artifacts and limits removal to former anchors', () => {
    for (const [pane,lower] of [['simulation','trace'],['trace','simulation']]) {
      expect(restore(atlas,{...envelope,study:{...study,context:{...study.context,pane,lower}}}).ok).toBe(false);
    }
    const empty = {bookmark:false,note:'',fallback:null};
    const id = 'component.old-record';
    expect(restore(atlas,{...envelope,study:{...study,artifacts:{[id]:empty}}}).ok).toBe(false);
    const state = start(atlas, {...study,artifacts:{[id]:{...empty,note:'preserved'},[atlas.startNode]:{...empty,bookmark:true}}});
    expect(reduce(atlas,state,{type:'remove-orphan',id:atlas.startNode})).toBe(state);
    const result = reduce(atlas,state,{type:'remove-orphan',id});
    expect(Object.keys(result.study.artifacts)).toEqual([atlas.startNode]);
    expect(state.study.artifacts[id]?.note).toBe('preserved');
  });
  it('retains eligible nodes and connections for every supported desktop family', () => {
    for (const applicability of ['Windows desktop','Windows 10','Windows 11','Windows Server']) {
      const view = project(atlas,{...study.context,filters:{applicability}});
      expect(view.nodes).toHaveLength(atlas.nodes.length);
      expect(view.edges).toHaveLength(atlas.records.relationships.length);
    }
    expect(project(atlas,{...study.context,filters:{applicability:'unknown'}}).nodes).toHaveLength(0);
  });
  it('records an explicit trace destination in browser history while replacing a manual trace step', () => {
    const initial = reduce(atlas,start(atlas),{type:'pane',pane:'context'});
    const event = atlas.events[2];
    if (!event) throw Error('Missing event.');
    const selected = reduce(atlas,initial,{type:'select',id:event.id});
    const step = reduce(atlas,initial,{type:'step',index:2});
    expect(navigationMode(initial.study.context, selected.study.context, selected.traceMovement)).toBe('push');
    expect(navigationMode(initial.study.context, step.study.context, step.traceMovement)).toBe('replace');
  });
  it('prevents a failed first check from unlocking or scoring its dependent lesson', () => {
    const failed = reduce(atlas,start(atlas),{type:'answer',index:(atlas.entry.check.answer+1)%3});
    const second = atlas.records.learningSteps[1];
    if (!second) throw Error('Missing lesson.');
    const locked = reduce(atlas,failed,{type:'lesson',id:second.id});
    expect(reduce(atlas,locked,{type:'answer',index:second.check.answer})).toBe(locked);
    expect(locked.study.attempts[atlas.entry.id]?.demonstrated).toBe(false);
    expect(locked.study.attempts[second.id]).toBeUndefined();
  });
  it('allows separation before the header but rejects whitespace inside the header name', () => {
    const c = start(atlas).draft;
    expect(recognize('c',c.replace('<windows.h>', '   <windows.h>')).ok).toBe(true);
    for (const invalid of ['< windows.h>', '<windows .h>', '<windows.\th>', '<windows.h >']) {
      expect(recognize('c',c.replace('<windows.h>',invalid))).toMatchObject({ok:false,error:{code:'LAYOUT'}});
    }
  });
});

describe('relationship markers', () => {
  it('preserves independent click targets for a parallel rule and multiple graph bridges', () => {
    const graph = project(atlas,{...study.context,projection:'graph'});
    const original = graph.edges[0];
    const left = graph.nodes[0], right = graph.nodes[2];
    if (!original || !left || !right) throw Error('Missing fixture topology.');
    const parallel = { ...original,id:'relationship.alternate',condition:'share=exclusive' };
    const first = { ...original,id:'relationship.cross',fromId:left.id,toId:right.id };
    const second = { ...first,id:'relationship.return',fromId:right.id,toId:left.id };
    const edges = [...graph.edges, parallel, first, second];
    const view = graphLayout(graph.nodes, edges, atlas.startNode);
    expect(view.bridges.size).toBe(3);
    const markers = [...view.bridges.values()];
    for (const [index, marker] of markers.entries()) {
      expect(marker.y).toBeGreaterThanOrEqual(22);
      expect(marker.y).toBeLessThanOrEqual(view.height-22);
      for (const other of markers.slice(index+1)) expect(Math.abs(marker.y-other.y)).toBeGreaterThanOrEqual(44);
    }
    for (const width of [620,800,1150]) {
      const map = layerLayout(atlas.nodes,[...atlas.records.relationships,parallel,first,second],width);
      expect(map.lines.size).toBe(atlas.records.relationships.length+3);
      const points = [...map.lines.values()];
      for (const [index, point] of points.entries()) {
        for (const prior of points.slice(0,index)) {
          expect(Math.abs(point.x-prior.x) >= 44 || Math.abs(point.y-prior.y) >= 44).toBe(true);
        }
        for (const box of map.boxes.values()) {
          expect(point.x+22 <= box.x || point.x-22 >= box.x+box.width
            || point.y+22 <= box.y || point.y-22 >= box.y+box.height).toBe(true);
        }
      }
    }
  });
});
