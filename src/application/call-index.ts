import { atlasFor, type Atlas } from '../domain/atlas.ts';
import type { Program } from '../domain/content/catalog-schema.ts';
import type { Execution } from '../domain/simulation/program.ts';

type Run=Extract<Execution,{ok:true}>;

// A call points at one teaching component. The order of calls is the
// learner's own. Only the topic's recorded relationships become arrows.
export function callIndex(root:Atlas,program:Program,run:Run){
  const atlas=atlasFor(root,'workflow.'+program.id);
  const entries=run.ir.commands.map(({op},index)=>{
    const range=run.ranges[index];
    const call=program.calls.find(c=>c.op===op);
    if(!range||!call)throw new Error('Unknown call in the validated sequence');
    const node=atlas.node('component.'+call.component);
    if(!node||!atlas.indexed.has(node.id))throw new Error('Unmapped teaching component');
    const frame=run.timeline[index];
    return {index,range,call,node,frame};
  });
  return {atlas,entries};
}
export type CallIndex=ReturnType<typeof callIndex>;

export function callNeighborhood(atlas:Atlas,id:string){
  const node=atlas.node(id);
  const links=atlas.related(node.id).map(edge=>{
    const outgoing=edge.fromId===id;
    const related=atlas.node(outgoing?edge.toId:edge.fromId);
    return {edge,related,outgoing};
  });
  const steps=atlas.events.flatMap((e,i)=>e.componentId===id?[i+1]:[]);
  return {node,links,steps};
}
