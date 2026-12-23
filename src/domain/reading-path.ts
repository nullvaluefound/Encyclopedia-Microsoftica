import type { Atlas, Component } from './atlas.ts';

export const pathCell=54;
const gutter=7;
const pitch=36;

// A column represents a step, even when a component is visited twice.
// A row is a responsibility in the order it first appears in this example.
// Nothing about the distance between points encodes execution time.
export function readingPath(atlas:Atlas, available:number) {
  const nodes=atlas.events.map(item=>atlas.node(item.componentId));
  const lanes:Component['layer'][]=Array.from(new Set(nodes.map(node=>node.layer)));
  const width=Math.max(nodes.length*pathCell,Math.floor(available));
  const dx=width/nodes.length;
  const height=lanes.length*pitch+2*gutter;
  const points=nodes.map((node,i)=>({
    node, x:(i+.5)*dx, y:gutter+(lanes.indexOf(node.layer)+.5)*pitch,
  }));
  const links=points.slice(1).map((to,i)=>{
    const from=points[i] as typeof to;
    const bend=dx*.48;
    const line='M'+from.x+' '+from.y+' C'+(from.x+bend)+' '+from.y+' '+(to.x-bend)+' '+to.y+' '+to.x+' '+to.y;
    return {line, x:(from.x+to.x)/2, y:(from.y+to.y)/2,
      angle:Math.atan2(to.y-from.y,dx-bend)*180/Math.PI};
  });
  return {lanes,width,height,points,links,gutter,pitch};
}
