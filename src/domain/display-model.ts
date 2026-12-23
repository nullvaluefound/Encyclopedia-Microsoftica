import type { Drawing } from './illustration.ts';

export type Point={x:number;y:number};
export type Rectangle=Point&{width:number;height:number};
export type Monitor=Rectangle&{id:'A'|'B'|'C';work:Rectangle};
function rect(x:number,y:number,width:number,height:number):Rectangle{return {x,y,width,height};}
export const screens=[
  {id:'A',...rect(0,0,1600,900),work:rect(0,0,1600,860)},
  {id:'B',...rect(-1280,180,1280,720),work:rect(-1232,180,1232,720)},
  {id:'C',...rect(320,-540,960,540),work:rect(320,-540,960,540)},
] as const satisfies readonly Monitor[];
export const bounds=rect(-1280,-540,2880,1440);
export const placements=[rect(-100,300,400,200),rect(500,-140,400,200),rect(-900,-400,400,200)] as const;
export const client=rect(-240,300,520,240);
export const points=[{x:0,y:0},{x:200,y:40},{x:260,y:40}] as const;
export const gap={x:-80,y:120};
export const rightEdge=(r:Rectangle)=>r.x+r.width;
export const bottomEdge=(r:Rectangle)=>r.y+r.height;
export const signed=(x:number)=>String(x).replace('-','−');
export const pair=(p:Point)=>'('+signed(p.x)+', '+signed(p.y)+')';
export const toScreen=(point:Point)=>({x:client.x+point.x,y:client.y+point.y});
export const panel=(work:Rectangle)=>rect(rightEdge(work)-240,bottomEdge(work)-120,240,120);
export function contains(box:Rectangle,point:Point){
  return point.x>=box.x&&point.x<rightEdge(box)&&point.y>=box.y&&point.y<bottomEdge(box);
}
export function distance(box:Rectangle,point:Point){
  return Math.hypot(Math.max(box.x-point.x,point.x-rightEdge(box),0),
    Math.max(box.y-point.y,point.y-bottomEdge(box),0));
}
export function overlap(rect:Rectangle,box:Rectangle){
  return Math.max(0,Math.min(rightEdge(rect),rightEdge(box))-Math.max(rect.x,box.x))
    *Math.max(0,Math.min(bottomEdge(rect),bottomEdge(box))-Math.max(rect.y,box.y));
}
export function cover(box:Rectangle) {
  const areas=screens.map(s=>overlap(box,s));
  const max=Math.max(...areas);
  const winners=screens.filter((_,i)=>max>0&&areas[i]===max);
  return {areas,winners,max};
}
export function locate(point:Point,policy:0|1|2){
  const direct=screens.find(s=>contains(s,point));
  const distances=screens.map(s=>distance(s,point));
  const nearest=screens.filter((_,i)=>distances[i]===Math.min(...distances));
  const matches=direct?[direct]:policy===0?[]:policy===1?[screens[0]]:nearest;
  return {direct,distances,matches};
}
export function displayResult({scene,chosen}:Drawing<'display'>){
  switch(scene){
    case 'bounds':return ['Left · '+signed(bounds.x),'Top · '+signed(bounds.y),'Width · '+bounds.width][chosen]+' px';
    case 'client':{
      const pt=toScreen(points[chosen]);
      return pair(pt)+' · '+locate(pt,0).direct?.id;
    }
    case 'point':{
      const {matches}=locate(gap,chosen);
      return matches.length===0?'NULL · no display contains this point':
        matches[0]?.id+' · '+(chosen===1?'primary':'nearest')+' display';
    }
    case 'rect':{
      const {winners,max}=cover(placements[chosen]);
      return max?winners[0]?.id+' · '+max+' px²':'NULL · no overlap';
    }
    case 'work':{
      const {work}=screens[chosen];
      return work.width+' × '+work.height+' · panel '+pair(panel(work));
    }
  }
}
