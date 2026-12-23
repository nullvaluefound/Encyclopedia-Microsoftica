import type { Component } from './atlas.ts';
import type { Directory, Slice } from './content/catalog.ts';
import { compareKeys } from './content/ordering.ts';

export const subjects = ['Foundations','System','Applications','Devices','Infrastructure'] as const;
export type Topic = Pick<Slice,'id'|'label'|'group'>;
export type Bridge = {from:Topic;to:Topic;shared:Component[]};
const alphabetical=(a:Topic,b:Topic)=>compareKeys(a.label.toLowerCase(),b.label.toLowerCase())||compareKeys(a.id,b.id);

// Adjacency is about what two lessons teach. Only identical component IDs
// qualify. An alias, shared source or similar name is insufficient.
export function topicNetwork(directory:Directory){
  const {members,index,slices}=directory;
  const sorted:Topic[]=[...slices.values()].map(({id,label,group})=>({id,label,group})).sort(alphabetical);
  const topics=new Map(sorted.map(item=>[item.id,item]));
  const adjacent=new Map<string,Bridge[]>();
  const frequency=(c:Component)=>members.get(c.id)?.length??topics.size;
  for(const from of sorted){
    const pairs=new Map<string,Bridge>();
    for(const item of slices.get(from.id)?.records.components??[]){
      const node=index.get(item.id);
      if(node?.kind!=='component') continue;
      for(const id of members.get(item.id)??[]){
        const to=topics.get(id);
        if(!to || from===to) continue;
        const link=pairs.get(id)??{from,to,shared:[]};
        link.shared.push(node);
        pairs.set(id,link);
      }
    }
    const links=[...pairs.values()];
    for(const {shared} of links){
      shared.sort((a,b)=>frequency(a)-frequency(b)||compareKeys(a.title,b.title)||compareKeys(a.id,b.id));
    }
    adjacent.set(from.id,links.sort((a,b)=>b.shared.length-a.shared.length||alphabetical(a.to,b.to)));
  }
  // Breadth first. Among equally short routes prefer specific shared
  // components over generic hubs found on many maps.
  function routes(id:string){
    const result=new Map<string,Bridge[]>();
    if(!topics.has(id))return result;
    const cost=new Map([[id,0]]);
    const queue=[id];
    result.set(id,[]);
    for(const key of queue){
      const steps=result.get(key)??[];
      for(const hop of adjacent.get(key)??[]){
        const prev=result.get(hop.to.id);
        if(prev && prev.length<=steps.length)continue;
        const first=hop.shared[0];
        const score=(cost.get(key)??0)+(first?frequency(first):topics.size);
        if(prev && score>=(cost.get(hop.to.id)??Infinity))continue;
        if(!prev)queue.push(hop.to.id);
        cost.set(hop.to.id,score);
        result.set(hop.to.id,[...steps,hop]);
      }
    }
    return result;
  }
  return {sorted,topics,routes,adjacent};
}

export function topicRing(topics:Topic[],origin:string){
  const others=topics.filter(item=>item.id!==origin);
  const groups=subjects.map(subject=>({subject,items:others.filter(item=>item.group===subject)}))
    .filter(group=>group.items.length);
  const turn=Math.PI*2;
  const gap=Math.min(0.075,turn/(2*Math.max(1,groups.length)));
  const pitch=(turn-gap*groups.length)/Math.max(1,others.length);
  let start=-Math.PI/2+gap/2;
  const arcs=groups.map(({subject,items})=>{
    const begin=start;
    const end=begin+items.length*pitch;
    // A staggered pair of rings doubles the spacing between adjacent targets
    // on each ring. The group gap lets every group start on the outer ring.
    const dots=items.map((item,i)=>({...item,angle:begin+(i+.5)*pitch,radius:i%2===0?195:174}));
    start=end+gap;
    return {subject,begin,end,dots};
  });
  return {arcs,dots:arcs.flatMap(arc=>arc.dots),pitch};
}

export function stopMarkers(path:Bridge[],point:(id:string)=>number|undefined){
  const markers:{id:string;angle:number;targetAngle:number;radius:number;subject:string;order:number}[]=[];
  if(path.length<2)return markers;
  for(const [order,{to}] of path.entries()){
    const targetAngle=point(to.id);
    if(targetAngle===undefined)continue;
    // Two tracks keep numbers outside the center caption. Closely related
    // subjects can have several stops within a few degrees. If the ray
    // is full, choose the nearest free edge of an occupied arc on any track.
    let best:{radius:number;angle:number;cost:number}|undefined;
    for(const radius of [151,127]){
      const lane=markers.filter(p=>p.radius===radius);
      const gap=2*Math.asin(12/radius);
      const candidates=[targetAngle,...lane.flatMap(p=>[p.angle-gap,p.angle+gap])];
      for(const angle of candidates){
        if(lane.some(p=>2*radius*Math.abs(Math.sin((p.angle-angle)/2))<23.99))continue;
        const cost=Math.abs(Math.sin((angle-targetAngle)/2));
        if(!best||cost<best.cost)best={radius,angle,cost};
      }
      if(best?.cost===0)break;
    }
    if(best)markers.push({id:to.id,angle:best.angle,targetAngle,radius:best.radius,subject:to.group,order});
  }
  return markers;
}
