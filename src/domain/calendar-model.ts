import type {Drawing} from './illustration.ts';

export const days=[
  {year:2024,month:2,day:29}, {year:2023,month:2,day:29}, {year:2024,month:3,day:1},
] as const;
export const leap=(y:number)=>y%4===0&&(y%100!==0||y%400===0);
const total=(y:number)=>365*(y-1)+Math.floor((y-1)/4)-Math.floor((y-1)/100)+Math.floor((y-1)/400);
export function februaryOrMarch({year,month,day}:typeof days[number]){
  const feb=leap(year)?29:28;
  if(month===2&&day>feb)return null;
  const count=total(year)-total(1601)+31+(month===3?feb:0)+day-1;
  return BigInt(count)*864000000000n;
}
export const formats=[
  {pattern:"yyyy'-'MM'-'dd",text:'2024-03-05'},
  {pattern:"MM'/'dd'/'yy",text:'03/05/24'},
  {pattern:'d MMMM yyyy',text:'5 March 2024'},
] as const;
export const rules=[
  {year:2023,month:0,order:0,name:'None'},
  {year:2024,month:4,order:1,name:'April'},
  {year:2025,month:3,order:2,name:'March'},
] as const;
export const awake=(time:number)=>Math.min(15,time)+Math.max(0,time-35);
export const marks=[0,15,50] as const;
export function calendarResult({scene,chosen}:Drawing<'calendar'>){
  switch(scene){
    case 'dates':{
      const value=februaryOrMarch(days[chosen]);
      return value===null?'Invalid date · no timestamp':value+' ticks';
    }
    case 'patterns':{
      const label=formats[chosen].text;
      return label+' · '+(label.length+1)+' required';
    }
    case 'years':{
      const {month,order,name}=rules[chosen];
      return month?name+' · '+(order===1?'first':'second')+' Sunday':'No daylight transition';
    }
    case 'awake':return (awake(60)-awake(marks[chosen]))+' seconds awake';
  }
}
