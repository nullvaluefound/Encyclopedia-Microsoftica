import type { Drawing } from './illustration.ts';

export const reads=[
  {key:'A',count:null,status:'ERROR_IO_INCOMPLETE'},
  {key:'B',count:8,status:'Complete'},
  {key:'C',count:null,status:'ERROR_OPERATION_ABORTED'},
] as const;
export const races=[
  {matched:true,aborted:true},
  {matched:true,aborted:false},
  {matched:false,aborted:false},
] as const;
export const packets=[
  {name:'A',key:7,count:8},
  {name:'B',key:7,count:null},
  {name:'C',key:9,count:4},
] as const;
export const limits=[2,1,4] as const;
export function batch(size:number){
  const rows=packets.slice(0,size);
  const successful=rows.filter(p=>p.count!==null);
  return {length:rows.length,good:successful.length,bytes:successful.reduce((n,p)=>n+p.count,0)};
}
export function asyncreadResult({scene,chosen}:Drawing<'asyncread'>):string{
  switch(scene){
    case 'poll':{
      const {count,status}=reads[chosen];
      return count===null?'FALSE · '+status:'TRUE · '+count+' B transferred';
    }
    case 'cancel':{
      const {matched,aborted}=races[chosen];
      return !matched?'ERROR_NOT_FOUND · already 8 B':aborted?'TRUE · later aborted':'TRUE · later 8 B';
    }
    case 'batch':{
      const {length,good,bytes}=batch(limits[chosen]);
      return length+(length===1?' entry':' entries')+' · '+good+(good===1?' success':' successes')+' · '+bytes+' B';
    }
  }
}
