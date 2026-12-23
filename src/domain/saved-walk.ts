import type { Directory } from './content/catalog.ts';
import type { Hop } from './connections.ts';
import { CanonicalIdSchema as id } from './content/schemas.ts';
import { z } from './validation.ts';

// A saved walk is a study aid, never a simulated trace. Keep immutable
// link identities, endpoints and directions so a new shortest path or an
// edited relationship cannot silently change a walk on the next visit.
export const maxSavedLinks=64;
const component=id.refine(key=>key.startsWith('component.'));
const relation=id.refine(key=>key.startsWith('relationship.'));
export const walkSchema=z.strictObject({
  origin:component, links:z.array(z.tuple([relation,component,z.boolean()])).min(1).max(maxSavedLinks),
}).refine(({origin,links})=>new Set([origin,...links.map(step=>step[1])]).size===links.length+1&&
  new Set(links.map(step=>step[0])).size===links.length);
export type Walk=z.infer<typeof walkSchema>;
export const walkKey=/^route\.[1-9]\d{0,3}$/;
export const walkKind='Study routes';

export function walkOf(hops:Hop[]):Walk|undefined{
  const first=hops[0];
  if(!first||hops.length>maxSavedLinks||hops.some((h,i)=>i>0&&h.origin.id!==hops[i-1]?.destination.id))return;
  return {origin:first.origin.id,links:hops.map(h=>[h.edge.id,h.destination.id,h.reverse])};
}

export function sameWalk(a:Walk|undefined,b:Walk){
  return !!a&&a.origin===b.origin&&a.links.length===b.links.length&&a.links.every(([edge,to,reverse],i)=>{
    const other=b.links[i];
    return other?.[0]===edge&&other[1]===to&&other[2]===reverse;
  });
}

export function findWalk(items:Record<string,{walk?:Walk|undefined}>,walk:Walk){
  return Object.keys(items).find(key=>walkKey.test(key)&&sameWalk(items[key]?.walk,walk));
}

export function nextWalkKey(items:Record<string,unknown>){
  let slot=1;
  while(Object.hasOwn(items,'route.'+slot))slot++;
  return 'route.'+slot;
}

export function resolveWalk(directory:Directory,walk:Walk){
  const hops:Hop[]=[];
  const nodes=[directory.index.get(walk.origin)];
  const topics=new Set<string>();
  let name=walk.origin;
  for(const [link,to,reverse] of walk.links){
    const origin=directory.index.get(name);
    const destination=directory.index.get(to);
    const edge=directory.index.get(link);
    const topicId=directory.members.get(link)?.[0];
    if(origin?.kind!=='component'||destination?.kind!=='component'||edge?.kind!=='relationship'||!topicId||
      edge.fromId!==(reverse?to:name)||edge.toId!==(reverse?name:to))return;
    nodes.push(destination);
    topics.add(topicId);
    hops.push({origin,destination,edge,reverse,topicId});
    name=to;
  }
  const first=hops[0],last=hops.at(-1);
  if(!first||!last)return;
  const caption=first.origin.title+' to '+last.destination.title;
  const info=hops.length+(hops.length===1?' link':' links')+' across '+topics.size+(topics.size===1?' map':' maps');
  const search=nodes.flatMap(n=>n?.kind==='component'?[n.title,n.shortTitle,...n.aliases]:[])
    .concat(hops.map(h=>h.edge.label)).join(' ');
  return {hops,topics:[...topics],caption,info,search,first};
}
export type SavedWalk=NonNullable<ReturnType<typeof resolveWalk>>;
