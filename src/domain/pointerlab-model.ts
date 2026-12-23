import type {Drawing} from './illustration.ts';
import {type Point, pair, contains} from './display-model.ts';

export const panelArea={x:100,y:60,width:120,height:80};
export const targets=[
  {name:'A',x:10,y:10,width:50,height:40},
  {name:'B',x:60,y:10,width:50,height:40}
] as const;
export const prepared={
  cursor:[{x:145,y:85},{x:-40,y:75},{x:0,y:0}],
  offset:[{x:145,y:85},{x:100,y:60},{x:80,y:50}],
  targets:[{x:59,y:30},{x:60,y:30},{x:60,y:50}]
} as const;
export const clickGaps=[180,480,650] as const;
export const trackFlags=[3,1,2] as const;
export const toClient=(pt:Point)=>({x:pt.x-panelArea.x,y:pt.y-panelArea.y});
export function targetResults(pt:Point){
  return targets.map(t=>t.name+' '+Number(contains(t,pt))).join(' · ');
}
export function visit(flags:number,duration:number){
  const hover=Boolean(flags&1)&&duration>=400;
  const leave=Boolean(flags&2);
  const result=hover?(leave?'Hover → Leave':'Hover only'):(leave?'Leave only':'No notification');
  return {hover,leave,result};
}
export function pointerlabResult({scene,chosen}:Drawing<'pointerlab'>){
  switch(scene){
    case 'cursor':{
      const pt=prepared.cursor[chosen];
      return pair(pt)+' · '+(pt.x<0?'left':'primary');
    }
    case 'offset':return 'Client '+pair(toClient(prepared.offset[chosen]));
    case 'targets':return targetResults(prepared.targets[chosen]);
    case 'timing':{
      const gap=clickGaps[chosen];
      return gap+(gap<=500?' ≤ 500 · true':' > 500 · false');
    }
    case 'tracking':return visit(trackFlags[chosen],600).result;
  }
}
