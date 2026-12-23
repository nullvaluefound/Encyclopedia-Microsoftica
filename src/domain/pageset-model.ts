import type {Drawing} from './illustration.ts';

export const PAGE=4096;
export const UNIT=16*PAGE;
export const offsets=[69632,65535,65536] as const;
export const lengths=[2,1,4098] as const;
export const inspected=[1,0,2] as const;
export const plans=[196608,262144,393216] as const;
export const pageName=(index:number)=>'ABCD'[index];
export const align=(address:number,unit:number)=>address-address%unit;
export function pageRange(start:number,length:number){
  const first=Math.floor(start/PAGE);
  const end=start+length-1;
  const last=Math.floor(end/PAGE);
  return {first,last,end,count:last-first+1};
}
export function afterCleanup(plan:number,offset=8191,length=2){
  const {first,last}=pageRange(offset,length);
  const states=[0,1,2,3].map(i=>plan===2?'Free':plan===1||(i>=first&&i<=last)?'Reserved':'Committed');
  const remaining=states.filter(state=>state==='Committed').length;
  return {states,remaining,held:plan===2?0:4};
}
export function gapText(delta:number){
  if(delta===0)return 'True · exactly at limit';
  return (delta>0?'True · ':'False · ')+Math.abs(delta)+' MiB '+(delta>0?'below':'over');
}
export const planMiB=(index:0|1|2)=>plans[index]/256;
export function pagesetResult({scene,chosen}:Drawing<'pageset'>){
  switch(scene){
    case 'units':{
      const value=offsets[chosen];
      return 'Reserve '+align(value,UNIT)+' · commit '+align(value,PAGE);
    }
    case 'span':{
      const {count}=pageRange(PAGE-1,lengths[chosen]);
      return count+(count===1?' page':' pages')+' · '+count*4+' KiB committed';
    }
    case 'resident':{
      const slot=inspected[chosen];
      return pageName(slot)+(slot===1?' · Valid 1 · resident':' · Valid 0 · outside set');
    }
    case 'retained':{
      const {remaining,held}=afterCleanup(chosen);
      return remaining+' committed · '+(held?held-remaining+' reserved only':'4 free');
    }
    case 'headroom':
      return gapText(1024-planMiB(chosen));
  }
}
