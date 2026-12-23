import type { Drawing } from './illustration.ts';
type Choice=0|1|2;
export const layouts=[
  {type:'GPT',slots:[true,true,true]},
  {type:'MBR',slots:[true,true,false,false]},
  {type:'RAW',slots:[]},
] as const;
export const partitions=[
  {type:'EFI system',id:'A',size:'512 MiB',symbol:'PARTITION_SYSTEM_GUID'},
  {type:'Basic data',id:'B',size:'32 GiB',symbol:'PARTITION_BASIC_DATA_GUID'},
  {type:'Basic data',id:'C',size:'64 GiB',symbol:'PARTITION_BASIC_DATA_GUID'},
] as const;
const single=[{disk:0,offset:16,length:64}] as const;
const pair=[{disk:1,offset:16,length:48},{disk:2,offset:16,length:80}] as const;
export function extents(choice:Choice){
  const source=choice===0?single:pair;
  const capacity=choice===2?2:1;
  const ready=capacity>=source.length;
  const rows=ready?source.map(r=>({...r,end:r.offset+r.length})):[];
  return {capacity,needed:source.length,rows,ready,total:ready?rows.reduce((sum,r)=>sum+r.length,0):undefined};
}
export const lengths=[8,3,2] as const;
export const gibibyte=1073741824;
export const sectors=[
  {logical:512,physical:512},
  {logical:512,physical:4096},
  {logical:4096,physical:4096},
] as const;
export function sectorAt(choice:Choice,index:number){
  const {logical,physical}=sectors[choice];
  const count=physical/logical;
  if(!Number.isInteger(index)||index<0||index>=count)return;
  return {start:index*logical,last:(index+1)*logical-1};
}
export function geometryResult({scene,chosen}:Drawing<'geometry'>){
  switch(scene){
    case 'layout':{
      const {type,slots}=layouts[chosen];
      return type+' · '+(slots.length?slots.filter(Boolean).length+' of '+slots.length+' entries used':'0 entries');
    }
    case 'entry':{
      const {type,id,size}=partitions[chosen];
      return type+' · '+id+' · '+size;
    }
    case 'span':{
      const {ready,needed,total}=extents(chosen);
      return ready?needed+(needed===1?' extent':' extents')+' · '+total+' MiB':needed+' records needed';
    }
    case 'length':return lengths[chosen]*gibibyte+' bytes · '+lengths[chosen]+' GiB';
    case 'sectors':return sectors[chosen].logical+' logical · '+sectors[chosen].physical+' physical';
  }
}
