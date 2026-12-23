import type {Drawing} from './illustration.ts';

export const triggerSets=[
  ['Daily at 09:00'],
  ['Daily at 09:00','Weekly on Monday at 15:00'],
  ['Daily at 08:00','Daily at 12:00','Daily at 16:00'],
] as const;
export const intervals=[1,2,7] as const;
export const cadence=[15,30,60] as const;
export const policies=['Parallel','Queue','Ignore new','Stop existing'] as const;
export const snapshots=[
  {name:'Ready',code:3,waiting:false,active:false,enabled:true},
  {name:'Queued',code:2,waiting:true,active:false,enabled:true},
  {name:'Running',code:4,waiting:false,active:true,enabled:true},
  {name:'Disabled',code:1,waiting:false,active:false,enabled:false},
] as const;

export function marker(offset:number){
  return String(9+Math.floor(offset/60)).padStart(2,'0')+':'+String(offset%60).padStart(2,'0');
}

export function opportunities(days:number,interval:number){
  return Array.from({length:days},(_,index)=>index+1).filter(day=>(day-1)%interval===0);
}

export function overlap(policy:number,minute:number){
  const finishA=policy===3?30:40;
  const startB=policy===2?undefined:policy===1?40:30;
  const finishB=startB===undefined?undefined:startB+20;
  const a=minute<finishA?'running':policy===3?'stopped':'complete';
  const b=minute<30?'due at 30':startB===undefined?'skipped':minute<startB?'waiting':
    finishB!==undefined&&minute>=finishB?'complete':'running';
  return {a,b,finishA,startB,finishB};
}

export function schedulerResult({scene,chosen}:Drawing<'scheduler'>){
  if(scene==='instances')return chosen+' · '+policies[chosen];
  if(scene==='states')return snapshots[chosen].code+' · '+snapshots[chosen].name;
  if(chosen===3)return;
  const count=triggerSets[chosen].length;
  const days=intervals[chosen];
  const step=cadence[chosen];
  switch(scene){
    case 'rules':return count+(count===1?' trigger':' triggers');
    case 'days':return days+(days===1?' day':' days')+' · next day '+(days+1);
    case 'period':return (step===60?'PT1H':'PT'+step+'M')+' · next '+marker(step);
  }
}
