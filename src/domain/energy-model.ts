import type { Drawing } from './illustration.ts';

export const machines=[
  {name:'Atlas',AoAc:true,SystemS3:false,SystemS4:true,HiberFilePresent:true},
  {name:'Studio',AoAc:false,SystemS3:true,SystemS4:true,HiberFilePresent:true},
  {name:'Kiosk',AoAc:false,SystemS3:true,SystemS4:false,HiberFilePresent:false},
] as const;

export const plans=[
  {name:'Desk',guid:'A',DC:300,AC:900},
  {name:'Travel',guid:'B',DC:60,AC:300},
  {name:'Projector',guid:'C',DC:0,AC:0},
] as const;
export const activeGuid='B';
export function idleStatus(limit:number,seconds:number){
  if(limit===0)return 'Disabled';
  if(seconds>=limit)return 'Reached';
  return (limit-seconds)+' s left';
}

export type RequestCounts={system:number;display:number};
export const cases=[
  {system:2,display:1,clear:'system'},
  {system:2,display:1,clear:'display'},
  {system:1,display:0,clear:'system'},
] as const;
export function clearCount({system,display}:RequestCounts,type:keyof RequestCounts):RequestCounts{
  return {system:system-Number(type==='system' && system>0),display:display-Number(type==='display' && display>0)};
}

export const events=[
  {guid:'GUID_ACDC_POWER_SOURCE',payload:2,meaning:'short-term source'},
  {guid:'GUID_CONSOLE_DISPLAY_STATE',payload:2,meaning:'display dimmed'},
  {guid:'GUID_BATTERY_PERCENTAGE_REMAINING',payload:37,meaning:'37% remaining'},
] as const;
export function energyResult({scene,chosen}:Drawing<'energy'>){
  switch(scene){
    case 'state':{
      const entry=machines[chosen];
      return (entry.AoAc?'S0 idle':'S3')+' · '+(entry.SystemS4?'S4 supported':'no S4 support');
    }
    case 'plan':{
      const id=plans[chosen].guid;
      return id+' · '+(id===activeGuid?'active':'inactive');
    }
    case 'timeout':{
      const seconds=plans[chosen].DC;
      return seconds+' s · '+(seconds?seconds/60+' min':'never by timeout');
    }
    case 'counts':{
      const c=cases[chosen];
      const result=clearCount(c,c.clear);
      return 'System '+result.system+' · Display '+result.display;
    }
    case 'notice':{
      const entry=events[chosen];
      return entry.payload+' · '+entry.meaning;
    }
  }
}
