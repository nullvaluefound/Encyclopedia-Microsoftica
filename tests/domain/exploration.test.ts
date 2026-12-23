import { it, expect } from 'vitest';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { connections } from '../../src/domain/connections.ts';
import { branchMap, fold, focusPoint, grow, inspectTree, nextBranches, origin, prune, recall, recordChange, treeLayout, treeLimit,
  type Tree, type Exploration } from '../../src/domain/exploration.ts';

if(staticContentManifest.status!=='ready')throw new Error('Missing original manifest');
const root=createAtlas(staticContentManifest.manifest,windowsCatalog,catalogIdentity.digest);
const topic='workflow.windows';
const graph=connections(root.directory,topic);
const start='component.ntdll';
const boundary='component.system-service-boundary';

it('opens from every component with one example per neighbor and preserves any chosen link in either direction',()=>{
  let directions=0;
  for(const {id} of graph.sorted){
    const initial=inspectTree(graph,id,root.directory.members.get(id)?.[0]??topic);
    expect(initial.points[0]?.component).toBe(id);
    expect(new Set(initial.points.map(p=>p.component)).size).toBe(initial.points.length);
    expect(initial.points.length).toBeLessThanOrEqual(4);
    expect(initial.points.length).toBeGreaterThan(1);
    for(const {edge,reverse,topicId,destination} of graph.around(id)){
      const tree=inspectTree(graph,id,topicId,edge.id);
      const chart=branchMap(graph,tree);
      const hop=chart.hops[0];
      expect([hop?.edge.id,hop?.reverse,chart.selected.topic,chart.selected.component]).toEqual(
        [edge.id,reverse,topicId,destination.id]);
      directions++;
    }
  }
  expect(directions).toBe(root.directory.allEdges.length*2);
},15000);

it('keeps parallel examples, reveals hidden nodes, refuses cycles and undoes an entire pruned branch',()=>{
  const base=origin(start,topic);
  const parallel=graph.around(start).filter(h=>h.destination.id===boundary).map(h=>h.edge.id);
  expect(parallel.length).toBeGreaterThanOrEqual(2);
  const first=grow(graph,base,[...parallel,...parallel],true);
  expect(first.points.length).toBe(parallel.length+1);
  const byLink=branchMap(graph,first);
  expect(byLink.hops[0]?.edge.id).toEqual(parallel.at(-1));
  expect(grow(graph,first,parallel,true)).toBe(first);
  expect(grow(graph,first,['missing'],false)).toBe(first);
  const batch=nextBranches(byLink.options,10);
  expect(batch.length).toBe(3);
  const more=grow(graph,first,batch,true);
  const children=more.points.filter(p=>p.parent===first.selected);
  expect(new Set(children.map(p=>p.component)).size).toBe(3);
  const hide=fold(focusPoint(more,first.selected));
  expect(branchMap(graph,hide).visible).toEqual(first.points);
  const reveal=focusPoint(hide,more.selected);
  expect(reveal).toEqual(more);
  expect(branchMap(graph,reveal).hops.map(h=>h.edge.id)).toEqual([parallel.at(-1),batch.at(-1)]);
  const initial:Exploration={tree:hide,past:[],future:[]};
  const cut=recordChange(initial,prune(hide));
  expect(cut.tree.points.length).toBe(parallel.length);
  expect(cut.tree.selected).toBe(1);
  expect(cut.tree.folded).toEqual([]);
  expect(prune(cut.tree)).toBe(cut.tree);
  const restored=recall(cut,false);
  expect(restored.tree).toBe(hide);
  expect(recall(restored,true)).toEqual(cut);
  const changed=recordChange(restored,reveal);
  expect(recall(changed,true)).toBe(changed);
  expect(nextBranches(byLink.options,0)).toEqual([]);
});

function checkLayout(tree:Tree){
  const chart=branchMap(graph,tree);
  for(const compact of [true,false]){
    const {entries,width,height,card,nodeHeight}=treeLayout(chart,false,compact);
    expect(entries.map(item=>item.point)).toEqual(chart.visible);
    for(const item of entries){
      const {x,y,point,reverse,curve,arrow}=item;
      expect(x>0&&y>0&&x+card<width&&y+nodeHeight<height).toBe(true);
      expect(entries.some(s=>s!==item&&Math.abs(s.x-x)<card&&Math.abs(s.y-y)<nodeHeight)).toBe(false);
      const parent=entries.find(e=>e.point.key===point.parent);
      if(!parent)continue;
      expect(parent.x+card).toBeLessThan(x);
      expect(curve).toContain('M '+(parent.x+card+2)+' '+(parent.y+nodeHeight/2));
      expect(arrow).toContain(' '+(y+nodeHeight/2)+' l '+(reverse?'8':'-8'));
    }
  }
}

it('keeps large diagrams bounded, readable and reversible through forty consecutive edits',()=>{
  const first=origin('component.application',topic);
  let state:Exploration={tree:first,past:[],future:[]};
  for(let i=0;i<treeLimit;i++){
    const choice=state.tree.points.findLast(p=>nextBranches(branchMap(graph,focusPoint(state.tree,p.key)).options,1).length);
    if(!choice)break;
    const tree=focusPoint(state.tree,choice.key);
    const edges=nextBranches(branchMap(graph,tree).options,1);
    // BranchMap moves focus outside edit history. The last focus change
    // can land on an earlier branch even when all 80 places are occupied.
    const focused={...state,tree};
    state=recordChange(focused,grow(graph,tree,edges,true));
    if(tree.points.length===treeLimit)expect(state).toBe(focused);
    else expect(state.tree.points).toHaveLength(tree.points.length+1);
  }
  expect(state.tree.points).toHaveLength(treeLimit);
  expect(state.past).toHaveLength(40);
  const rootTree=focusPoint(state.tree,1);
  expect(grow(graph,rootTree,graph.around(rootTree.points[0]?.component??'').map(h=>h.edge.id),true)).toBe(rootTree);
  checkLayout(rootTree);
  checkLayout(fold(rootTree));
  checkLayout(grow(graph,first,graph.around('component.application').map(h=>h.edge.id),false));
  const end=state;
  for(let i=1;i<=50;i++){
    state=recall(state,false);
    expect(state.tree.points).toHaveLength(treeLimit-Math.min(40,i));
  }
  expect(state.tree.points).toHaveLength(treeLimit-40);
  for(let i=0;i<50;i++)state=recall(state,true);
  expect(state.tree).toBe(end.tree);
});
