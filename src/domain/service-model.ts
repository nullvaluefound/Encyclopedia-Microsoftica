import type {Drawing} from './illustration.ts';

export const registrations=[
  {key:'AtlasRender',display:'Atlas Renderer',start:2},
  {key:'AtlasIndex',display:'Atlas Index',start:3},
  {key:'AtlasQueue',display:'Print Queue',start:4},
] as const;
export const modes={2:'Automatic',3:'Demand',4:'Disabled'} as const;
export const timings=[{start:2,flag:false},{start:2,flag:true},{start:3,flag:true}] as const;
export function effective(start:keyof typeof modes,flag:boolean){
  return modes[start]+' · '+(start!==2?'flag ignored':flag?'delayed group':'regular group');
}
export const reports=[
  {state:'Pending',checkpoint:1,hint:3000,stage:'Data opened'},
  {state:'Pending',checkpoint:2,hint:1000,stage:'Index ready'},
  {state:'Running',checkpoint:0,hint:0,stage:'Ready'},
] as const;
export const supported=[1,3,9] as const;
export const bits=[{value:1,name:'Stop'},{value:2,name:'Pause / continue'},{value:8,name:'Parameter change'}] as const;
export function accepts(mask:number,bit:number){return (mask&bit)!==0;}
export function serviceResult({scene,chosen}:Drawing<'service'>){
  const {display,start}=registrations[chosen];
  const timing=timings[chosen];
  const progress=reports[chosen];
  const mask=supported[chosen];
  switch(scene){
    case 'names':return display+' · '+display.length+' chars';
    case 'startup':return start+' · '+modes[start];
    case 'delay':return effective(timing.start,timing.flag);
    case 'progress':return progress.state+' · '+progress.checkpoint+' · '+progress.hint+' ms';
    case 'controls':return '0x0'+mask+' · Stop'+(accepts(mask,2)?' and pause':accepts(mask,8)?' and parameters':'');
  }
}
