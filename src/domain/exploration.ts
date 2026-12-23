import type {connections,Hop} from './connections.ts';

type Network=ReturnType<typeof connections>;

// A component can appear in separate branches, but never twice in one
// ancestry. Each node keeps the specific link and lesson that brought it here.
export type BranchPoint={
  key:number;
  parent:number;
  component:string;
  topic:string;
  edge:string;
};
export type Tree={
  points:BranchPoint[];
  selected:number;
  folded:number[];
  serial:number;
};
export type Exploration={tree:Tree;past:Tree[];future:Tree[]};
export const treeLimit=80;
const keep=40;
export const origin=(component:string,topic:string):Tree=>({
  points:[{key:1,parent:0,component,topic,edge:''}],selected:1,folded:[],serial:1,
});

export function branchMap(graph:Network,tree:Tree){
  const points=new Map(tree.points.map(item=>[item.key,item]));
  const children=new Map<number,BranchPoint[]>();
  const incoming=new Map<number,Hop>();
  for(const item of tree.points){
    const parent=points.get(item.parent);
    if(!parent)continue;
    const via=graph.around(parent.component).find(hop=>hop.edge.id===item.edge&&hop.destination.id===item.component);
    if(!via)throw new Error('Invalid branch link');
    incoming.set(item.key,via);
    const list=children.get(parent.key)??[];
    list.push(item);
    children.set(parent.key,list);
  }
  const root=points.get(1);
  const selected=points.get(tree.selected);
  if(!root||!selected)throw new Error('Missing branch point');
  const line:BranchPoint[]=[];
  const hops:Hop[]=[];
  const ancestors=new Map<string,number>();
  for(let current:BranchPoint|undefined=selected;current;current=points.get(current.parent)){
    if(ancestors.has(current.component))throw new Error('Cycle in a branch');
    ancestors.set(current.component,current.key);
    line.unshift(current);
    const via=incoming.get(current.key);
    if(via)hops.unshift(via);
  }
  const visible:BranchPoint[]=[];
  function visit(node:BranchPoint){
    visible.push(node);
    if(!tree.folded.includes(node.key))children.get(node.key)?.forEach(visit);
  }
  visit(root);
  const options=graph.around(selected.component).map(hop=>{
    const attached=children.get(selected.key)?.find(item=>item.edge===hop.edge.id);
    const ancestor=ancestors.get(hop.destination.id);
    return {hop,attached,ancestor};
  });
  return {root,selected,points,visible,children,incoming,line,hops,options};
}

// Prefer new components before parallel examples of one relationship.
// Individual links always remain selectable in the inspector.
export function nextBranches(options:ReturnType<typeof branchMap>['options'],capacity:number){
  const seen=new Set(options.flatMap(item=>item.attached?[item.attached.component]:[]));
  const primary:string[]=[];
  const later:string[]=[];
  for(const {hop,attached,ancestor} of options){
    if(attached||ancestor!==undefined)continue;
    (seen.has(hop.destination.id)?later:primary).push(hop.edge.id);
    seen.add(hop.destination.id);
  }
  return [...primary,...later].slice(0,Math.max(0,Math.min(3,capacity)));
}

export function focusPoint(tree:Tree,key:number){
  if(key===tree.selected)return tree;
  const points=new Map(tree.points.map(item=>[item.key,item]));
  const next=points.get(key);
  if(!next)return tree;
  const reveal=new Set<number>();
  for(let at=points.get(next.parent);at;at=points.get(at.parent))reveal.add(at.key);
  return {...tree,selected:key,folded:tree.folded.filter(item=>!reveal.has(item))};
}

export function grow(graph:Network,tree:Tree,edges:string[],follow:boolean){
  const {selected,options}=branchMap(graph,tree);
  const added:BranchPoint[]=[];
  for(const edge of new Set(edges)){
    const candidate=options.find(item=>item.hop.edge.id===edge);
    if(!candidate||candidate.ancestor!==undefined||candidate.attached)continue;
    if(tree.points.length+added.length>=treeLimit)break;
    const {hop}=candidate;
    added.push({key:tree.serial+added.length+1,parent:selected.key,component:hop.destination.id,edge,topic:hop.topicId});
  }
  const last=added.at(-1);
  if(!last)return tree;
  return {points:[...tree.points,...added],serial:last.key,selected:follow?last.key:tree.selected,
    folded:tree.folded.filter(key=>key!==selected.key)};
}

export function inspectTree(graph:Network,component:string,topic:string,edge=''){
  const seen=new Set<string>();
  const options=graph.around(component);
  const seed:string[]=[];
  const choose=(hop?:Hop)=>{
    if(hop&&!seen.has(hop.destination.id)){
      seed.push(hop.edge.id);
      seen.add(hop.destination.id);
    }
  };
  const selected=options.find(item=>item.edge.id===edge);
  choose(selected);
  // Include a link in each direction when possible.
  for(const reverse of [false,true])choose(options.find(hop=>hop.reverse===reverse&&!seen.has(hop.destination.id)));
  for(const hop of options){
    if(seed.length>=3)break;
    choose(hop);
  }
  const start=grow(graph,origin(component,topic),seed,false);
  return selected?focusPoint(start,2):start;
}

export function fold(tree:Tree){
  const {selected}=tree;
  if(!tree.points.some(p=>p.parent===selected))return tree;
  const folded=tree.folded.includes(selected)?tree.folded.filter(k=>k!==selected):[...tree.folded,selected];
  return {...tree,folded};
}

export function prune(tree:Tree){
  const start=tree.points.find(p=>p.key===tree.selected);
  if(!start?.parent)return tree;
  // A child is always appended after its parent.
  const removed=new Set([start.key]);
  for(const item of tree.points)if(removed.has(item.parent))removed.add(item.key);
  return {...tree,selected:start.parent,points:tree.points.filter(p=>!removed.has(p.key)),
    folded:tree.folded.filter(key=>!removed.has(key)&&key!==start.parent)};
}

export function recordChange(state:Exploration,next:Tree):Exploration{
  if(state.tree===next)return state;
  return {past:[...state.past.slice(1-keep),state.tree],tree:next,future:[]};
}
export function recall(state:Exploration,redo:boolean):Exploration{
  const {past,tree,future}=state;
  const change=redo?future[0]:past.at(-1);
  if(!change)return state;
  return redo?{past:[...past,tree],tree:change,future:future.slice(1)}:
    {past:past.slice(0,-1),tree:change,future:[tree,...future]};
}

export type Layout=ReturnType<typeof treeLayout>;
export function treeLayout(state:ReturnType<typeof branchMap>,narrow:boolean,tight:boolean){
  const card=tight?152:182;
  const height=tight?88:102;
  const gap=tight?42:56;
  const row=height+(tight?12:16);
  const inset=16;
  const coordinates=new Map<number,{x:number;y:number;depth:number}>();
  const visible=new Set(state.visible.map(p=>p.key));
  let leaves=0;
  let widest=0;
  function place(node:BranchPoint,depth:number):number{
    const levels=(state.children.get(node.key)??[]).filter(p=>visible.has(p.key)).map(child=>place(child,depth+1));
    const y=levels.length?((levels[0]??0)+(levels.at(-1)??0))/2:leaves++*row+inset;
    const x=depth*(card+gap)+inset;
    widest=Math.max(widest,x+card+inset);
    coordinates.set(node.key,{x,y,depth});
    return y;
  }
  place(state.root,0);
  const entries=state.visible.map((point,index)=>{
    const position=coordinates.get(point.key);
    if(!position)throw new Error('Missing diagram coordinate');
    const previous=coordinates.get(point.parent);
    const reverse=state.incoming.get(point.key)?.reverse??false;
    const width=position.x-(previous?.x??0)-card;
    const from=(previous?.x??0)+card+2;
    const to=position.x-2;
    const y1=(previous?.y??0)+height/2;
    const y2=position.y+height/2;
    // Put both arrowheads beside their own child. Multiple incoming
    // arrows would otherwise overlap on the parent.
    const bend=width*.44;
    const curve=previous?'M '+from+' '+y1+' C '+(from+bend)+' '+y1+' '+(to-bend)+' '+y2+' '+(to-6)+' '+y2:'';
    const arrow=previous?(reverse?'M '+(to-9)+' '+y2+' l 8 -4 v 8 Z':'M '+to+' '+y2+' l -8 -4 v 8 Z'):'';
    return {...position,point,reverse,curve,arrow,index};
  });
  return {entries,width:narrow?0:widest,height:narrow?0:inset*2+leaves*row-(row-height),card,nodeHeight:height};
}
