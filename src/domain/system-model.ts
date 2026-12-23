import type { Drawing } from './illustration.ts';

export const drives=[
  {letter:'C',code:3,type:'fixed drive'},
  {letter:'R',code:2,type:'removable media'},
  {letter:'D',code:5,type:'optical drive'},
] as const;
export const reports=[
  {state:'Starting',id:'May be unreliable',output:'Process ID may be unreliable'},
  {state:'Running',id:'216',output:'Process ID valid · example 216'},
  {state:'Stopped',id:'Invalid',output:'Process ID invalid'},
] as const;
export const updates=[
  {stage:'Detected',downloaded:false,installed:false,output:'Detected · awaiting content'},
  {stage:'Downloaded',downloaded:true,installed:false,output:'Content ready · installation pending'},
  {stage:'Completed',downloaded:true,installed:true,output:'Installation complete'},
] as const;
export const logStats=[
  {name:'Record count',value:128,unit:'records'},
  {name:'File size',value:1048576,unit:'bytes'},
] as const;
export const machineViews=[
  {image:'x86',mode:'WOW64',reported:'I386'},
  {image:'x64',mode:'Native',reported:'UNKNOWN'},
] as const;
export function clockUnits(frequency:number){
  const ticks=25000;
  const seconds=ticks/frequency;
  return {ticks,seconds,ms:seconds*1000,us:seconds*1000000};
}
export function systemResult({chosen,scene}:Drawing<'system'>){
  switch(scene){
    case 'drive':return drives[chosen].code+' · '+drives[chosen].type;
    case 'service':return reports[chosen].output;
    case 'update':return updates[chosen].output;
    default:if(chosen===2)return;
  }
  switch(scene){
    case 'startup':return 'FirmwareTypeUefi · '+(chosen===0);
    case 'flags':return 'Started flag '+(chosen?'set':'clear');
    case 'ticks':{
      const {ms,us}=clockUnits(10000000);
      return chosen?us.toLocaleString('en-US')+' microseconds':ms+' milliseconds';
    }
    case 'architecture':return 'Process '+machineViews[chosen].reported+' · native AMD64';
    case 'log':return logStats[chosen].value.toLocaleString('en-US')+' '+logStats[chosen].unit;
  }
}
