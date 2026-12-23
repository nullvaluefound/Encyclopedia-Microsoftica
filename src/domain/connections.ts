import type { Component, Edge } from './atlas.ts';
import type { Directory } from './content/catalog.ts';
import { compareKeys } from './content/ordering.ts';

export type Hop = {
  origin: Component;
  destination: Component;
  topicId: string;
  edge: Edge;
  reverse: boolean;
};

// A study route can walk a relationship backwards. Never replace the
// published edge, change its direction or manufacture a runtime event.
export function connections(directory: Directory, preferredTopic: string) {
  const nodes = new Map<string, Component>();
  const adjacent = new Map<string, Hop[]>();
  for (const record of directory.index.values()) {
    if (record.kind === 'component') {
      nodes.set(record.id, record);
      adjacent.set(record.id, []);
    }
  }
  for (const edge of directory.allEdges) {
    const from = nodes.get(edge.fromId);
    const to = nodes.get(edge.toId);
    const topicId = directory.members.get(edge.id)?.[0];
    if (!from || !to || !topicId) throw new Error('Invalid connection in catalog');
    adjacent.get(from.id)?.push({ origin: from, destination: to, edge, reverse: false, topicId });
    adjacent.get(to.id)?.push({ origin: to, destination: from, edge, reverse: true, topicId });
  }
  // Stable ties favor the current diagram and then its illustrated path.
  const rank = (hop: Hop) => Number(hop.reverse)*4 + Number(hop.topicId !== preferredTopic)*2
    + Number(!hop.edge.projections.includes('trace'));
  for (const group of adjacent.values()) {
    group.sort((a,b) => rank(a)-rank(b) || a.edge.order-b.edge.order || compareKeys(a.edge.id,b.edge.id));
  }
  const sorted = [...nodes.values()].sort((a,b) => compareKeys(a.title.toLowerCase(),b.title.toLowerCase())
    || compareKeys(a.id,b.id));
  return {
    sorted,
    around(origin:string){
      return (adjacent.get(origin)??[]) as readonly Hop[];
    },
    from(origin: string, forwardOnly = false) {
      const seen = new Map<string,Hop[]>();
      if (!nodes.has(origin)) return seen;
      seen.set(origin, []);
      // Insertions are visited in breadth-first order. First discovery
      // therefore gives a route with the smallest possible number of edges.
      for (const [id, route] of seen) {
        for (const hop of adjacent.get(id) ?? []) {
          if ((forwardOnly && hop.reverse) || seen.has(hop.destination.id)) continue;
          seen.set(hop.destination.id, [...route, hop]);
        }
      }
      return seen;
    },
  };
}

// Keep two related components together even when several lessons explain
// the same link. Direction belongs to the published relationship.
export type Branch={component:Component;links:Hop[];incoming:boolean};
export function branches(directory:Directory,group:readonly Hop[],filter:string,topic:string) {
  const incoming=new Map<string,Branch>();
  const outgoing=new Map<string,Branch>();
  const maps=new Map<string,string>();
  const words=filter.trim().toLowerCase().split(/\s+/);
  for(const item of group) {
    const {topicId,edge,destination,reverse}=item;
    const label=directory.slices.get(topicId)?.label??'';
    maps.set(topicId,label);
    if(topic&&topicId!==topic)continue;
    const body=[label,edge.label,edge.relationshipType,destination.title,destination.shortTitle,...destination.aliases]
      .join(' ').toLowerCase();
    if(!words.every(w=>body.includes(w)))continue;
    const targets=reverse?incoming:outgoing;
    const entry=targets.get(destination.id)??{component:destination,links:[],incoming:reverse};
    entry.links.push(item);
    targets.set(destination.id,entry);
  }
  const outputs=[...outgoing.values()];
  const inputs=[...incoming.values()];
  const count=[...inputs,...outputs].reduce((n,b)=>n+b.links.length,0);
  return {inputs,outputs,count,maps:[...maps.entries()].sort((a,b)=>compareKeys(a[1],b[1]))};
}

export function matchComponents(sorted:Component[], input:string) {
  const q=input.trim().toLowerCase();
  if (!q) return sorted;
  const scored=sorted.map(item=>{
    const names=[item.title,item.shortTitle,...item.aliases,item.id].map(s=>s.toLowerCase());
    const rank=names.includes(q)?0:names.some(s=>s.startsWith(q))?1:names.some(s=>s.includes(q))?2:
      q.split(/\s+/).every(w=>names.some(s=>s.includes(w)))?3:4;
    return {item,rank};
  });
  return scored.filter(s=>s.rank<4).sort((a,b)=>a.rank-b.rank).map(s=>s.item);
}
