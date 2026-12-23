import type { Directory } from './content/catalog.ts';
import type { connections,Hop } from './connections.ts';

export type RouteDraft={
  from:string; topic:string; steps:string[]; cursor:number; forward:boolean;
  topicOnly:boolean; next:string; second:string; filter:string; at:number;
};
type Network=ReturnType<typeof connections>;
export const maxRoute=16;

export function beginRoute(from:string,topic:string,next=''):RouteDraft{
  return {from,topic,next,steps:[],cursor:0,forward:false,topicOnly:false,second:'',filter:'',at:0};
}

// A manual route names the exact published links, including parallel
// relationships for a pair of components in different chapters.
export function routeState(graph:Network,draft:RouteDraft){
  const nodes=new Set([draft.from]);
  const hops:Hop[]=[];
  let id=draft.from;
  for(const edgeId of draft.steps.slice(0,Math.max(0,Math.min(draft.cursor,maxRoute)))){
    const hop=graph.around(id).find(candidate=>candidate.edge.id===edgeId);
    if(!hop||nodes.has(hop.destination.id))break;
    hops.push(hop);
    id=hop.destination.id;
    nodes.add(id);
  }
  const remaining=maxRoute-hops.length;
  const topic=hops.at(-1)?.topicId??draft.topic;
  function choices(origin:string){
    return graph.around(origin).filter(hop=>!nodes.has(hop.destination.id)&&
      (!draft.forward||!hop.reverse)&&(!draft.topicOnly||hop.topicId===draft.topic));
  }
  const branches=remaining?choices(id):[];
  const first=branches.find(item=>item.edge.id===draft.next)??branches[0];
  const following=remaining>1&&first?choices(first.destination.id).filter(item=>item.destination.id!==first.destination.id):[];
  return {id,topic,hops,remaining,branches,first,following};
}

export function matchingBranches(directory:Directory,hops:readonly Hop[],text:string){
  const words=text.trim().toLowerCase().split(/\s+/);
  return hops.filter(({destination,topicId,edge})=>{
    const label=directory.slices.get(topicId)?.label;
    const terms=[destination.title,destination.shortTitle,...destination.aliases,label,edge.label,edge.relationshipType.replaceAll('-',' ')].join(' ').toLowerCase();
    return words.every(word=>terms.includes(word));
  });
}

export function moveAlong(graph:Network,draft:RouteDraft,position:number):RouteDraft{
  if(position===draft.cursor||!Number.isInteger(position)||position<0||position>draft.steps.length)return draft;
  const shifted={...draft,cursor:position,next:draft.steps[position]??'',second:draft.steps[position+1]??'',filter:'',at:0};
  return routeState(graph,shifted).hops.length===position?shifted:draft;
}

export function extendRoute(graph:Network,draft:RouteDraft,selected:string,second=''):RouteDraft{
  const {hops,branches,following}=routeState(graph,{...draft,next:selected});
  if(hops.length!==draft.cursor||!branches.some(hop=>hop.edge.id===selected))return draft;
  if(second&&!following.some(hop=>hop.edge.id===second))return draft;
  const steps=[...draft.steps.slice(0,draft.cursor),selected,...(second?[second]:[])];
  return {...draft,steps,cursor:steps.length,next:'',second:'',filter:'',at:0};
}
