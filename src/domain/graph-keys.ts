import type { Projection } from './atlas.ts';

export const graphKeys=['Home','End','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'];

// Incoming branches appear to the left of the center and outgoing branches
// to its right. When a pair has both directions, the incoming lane wins,
// matching the geometry. Include explicit edge stops even for return paths.
export function graphNeighbor(view:Pick<Projection,'nodes'|'edges'>,center:string,id:string,key:string){
  const {nodes,edges}=view;
  const ids=nodes.map(item=>item.id);
  if(key==='Home')return ids.includes(center)?center:ids[0];
  if(key==='End')return edges.at(-1)?.id??ids.at(-1);
  const lane=(subject:string)=>subject===center?0:edges.some(e=>e.fromId===subject&&e.toId===center)?-1:1;
  const side=key==='ArrowLeft'?-1:key==='ArrowRight'?1:0;
  const link=edges.find(e=>e.id===id);
  const vertical=(order:string[])=>{
    const index=order.indexOf(id);
    if(index<0||!order.length)return;
    return order[(index+(key==='ArrowUp'?-1:1)+order.length)%order.length];
  };
  if(link){
    if(!side)return vertical(edges.map(e=>e.id));
    const reverse=lane(link.fromId)>lane(link.toId);
    return (side<0)!==reverse?link.fromId:link.toId;
  }
  if(!ids.includes(id))return;
  if(!side){
    if(id===center){
      const branches=ids.filter(value=>value!==center);
      return key==='ArrowUp'?branches.at(-1):branches[0];
    }
    return vertical(ids.filter(value=>lane(value)===lane(id)));
  }
  const links=edges.filter(e=>e.fromId===id||e.toId===id);
  const other=(e:(typeof links)[number])=>e.fromId===id?e.toId:e.fromId;
  const matching=links.filter(edge=>Math.sign(lane(other(edge))-lane(id))===side);
  const direct=matching.find(edge=>other(edge)===center);
  if(direct)return direct.id;
  const ordered=matching.sort((a,b)=>ids.indexOf(other(a))-ids.indexOf(other(b)));
  const middle=ordered[Math.floor((ordered.length-1)/2)];
  return middle?.id??links.find(edge=>side===1?edge.fromId===id:edge.toId===id)?.id;
}
