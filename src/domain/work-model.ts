import type { Drawing } from './illustration.ts';
type Index=0|1|2;
type Owner='A'|'B'|'Free';
type Lock={owner:Owner;depth:number};
export function ownership(kind:'mutex'|'section',choice:Index){
  const mutex:Lock[]=[{owner:'A',depth:1},{owner:'A',depth:2},{owner:'B',depth:1}];
  const section:Lock[]=[{owner:'Free',depth:0},{owner:'B',depth:1},{owner:'A',depth:1}];
  const before=(kind==='mutex'?mutex:section)[choice];
  if(!before)throw Error('Unknown lock snapshot');
  const allowed=before.owner!=='B';
  const depth=before.depth+(allowed?(kind==='mutex'?-1:1):0);
  const after:Lock={owner:!depth?'Free':allowed?'A':'B',depth};
  return {before,after,allowed};
}
export const flags=[
  {target:'A',bits:0,label:'no flags'},
  {target:'A',bits:1,label:'HANDLE_FLAG_INHERIT'},
  {target:'B',bits:2,label:'HANDLE_FLAG_PROTECT_FROM_CLOSE'},
] as const;
export const slots=[
  {name:'Scratch',a:'Scratch A',b:'Scratch B',output:'A’s scratch pointer'},
  {name:'Spare',a:'NULL',b:'Scratch B2',output:'NULL · ERROR_SUCCESS'},
  {name:'Format',a:'Format A',b:'Format B',output:'A’s format pointer'},
] as const;
export const exits=[
  {state:'Running',code:259,meaning:'STILL_ACTIVE'},
  {state:'Finished',code:0,meaning:'work complete'},
  {state:'Finished',code:5,meaning:'input declined'},
] as const;
export const levels=[
  {name:'ISR',level:'DIRQL',wait:'No blocking',description:'The interrupt level depends on the device.'},
  {name:'DPC',level:'DISPATCH_LEVEL',wait:'No blocking',description:'This callback handles brief follow-up work.'},
  {name:'Work item',level:'PASSIVE_LEVEL',wait:'Check requirements',description:'Some blocking calls can be used in this context.'},
] as const;
export const requests=[
  {packet:'A',operation:'IRP_MJ_READ',direction:'from device'},
  {packet:'B',operation:'IRP_MJ_WRITE',direction:'to device'},
  {packet:'C',operation:'IRP_MJ_CLOSE',direction:'no transfer'},
] as const;
export const priority=[
  {label:'Normal',relative:0},
  {label:'Below',relative:-1},
  {label:'Above',relative:1},
] as const;
export function callbackQueue(alertable:boolean,later:boolean){
  const now=alertable?1:0;
  const next=later&&!alertable?1:0;
  return {now,next,queued:1-now-next};
}
export function dpcEvent(chosen:Index,attempted:boolean){
  const queued=chosen===1;
  return {name:(['A','B','C'] as const)[chosen],queued:queued||attempted,added:attempted&&!queued};
}

export function workResult({chosen,scene}:Drawing<'work'>){
  switch(scene){
    case 'priority':return 'Base priority '+(8+priority[chosen].relative);
    case 'exit':return exits[chosen].code+' · '+exits[chosen].meaning;
    case 'handle':return flags[chosen].bits+' · '+flags[chosen].label;
    case 'mutex':{
      const {owner,depth}=ownership(scene,chosen).after;
      return (depth?owner+' still owns it':'Available')+' · '+depth+' outstanding';
    }
    case 'section':{
      const {after,allowed}=ownership(scene,chosen);
      return after.owner+' owns it · '+(allowed?'depth '+after.depth:'A skips work');
    }
    case 'slots':return slots[chosen].output;
    case 'wait':return chosen===2?undefined:callbackQueue(!chosen,false).now?'WAIT_IO_COMPLETION · 1 callback':'0 · 0 callbacks';
    case 'queue':{
      const {name,added}=dpcEvent(chosen,true);
      return (added?'TRUE':'FALSE')+' · 1 entry · '+name;
    }
    case 'level':return levels[chosen].level;
    case 'direction':return requests[chosen].operation+' · '+requests[chosen].direction;
  }
}
