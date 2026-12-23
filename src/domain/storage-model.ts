import type { Drawing } from './illustration.ts';

type Id=0|1|2;
export const hints=['FILE_FLAG_SEQUENTIAL_SCAN','FILE_FLAG_RANDOM_ACCESS','FILE_ATTRIBUTE_NORMAL · no hint'] as const;
export const visits=[[1,2,3,4],[3,1,4,2],[]] as const;
export const halves=[{high:0,low:2048},{high:1,low:7},null] as const;
export const ranges=[[true,false,false,false],[true,false,false,true],[false,false,false,false]] as const;
export const readings=['11:55','12:00','12:05'] as const;
export const timeOrder=['−1 · before noon','0 · same recorded time','1 · after noon'] as const;
export const snapshots=[
  {before:['A'],later:['A']},
  {before:['B','C'],later:['B','C']},
  {before:['D','E'],later:['D']},
] as const;
export const queues=[
  {delivered:['A'],waiting:['B','C']},
  {delivered:['A'],waiting:[]},
  {delivered:[],waiting:['A','B','C']},
  {delivered:[],waiting:[]}
] as const;
export const counts=[0,1,3] as const;
export const pipes=[
  {id:'0x81',incoming:true,size:16,mode:'Interrupt'},
  {id:'0x02',incoming:false,size:64,mode:'Bulk'},
  {id:'0x83',incoming:true,size:64,mode:'Bulk'}
] as const;
export const reportLengths=[3,5,9] as const;
export function fileLength(at:Id){
  const pair=halves[at];
  return pair?pair.high*2**32+pair.low:null;
}
export function sparseRanges(data:readonly boolean[]){
  const used=data.filter(Boolean).length;
  return {physical:used*4,logical:data.length*4,gaps:data.length-used};
}
export function storageResult({scene,chosen}:Drawing<'storage'>){
  if(scene==='queue'){
    const {delivered,waiting}=queues[chosen];
    return waiting.length+' queued · '+delivered.length+' delivered';
  }
  if(chosen===3)return;
  switch(scene){
    case 'cache':return hints[chosen];
    case 'fields':return halves[chosen]?fileLength(chosen)+' bytes':'Folder · no size shown';
    case 'holes':{
      const {physical,logical}=sparseRanges(ranges[chosen]);
      return physical+' MiB stored · '+logical+' MiB long';
    }
    case 'time':return timeOrder[chosen];
    case 'shadow':{
      const n=snapshots[chosen].before.length;
      return 'Set '+(chosen+1)+' · '+n+(n===1?' volume':' volumes')+' at creation';
    }
    case 'endpoint':return 'Interface 2 · '+counts[chosen]+' data endpoint'+(counts[chosen]===1?'':'s');
    case 'pipe':{
      const {id,incoming,size}=pipes[chosen];
      return id+' · '+(incoming?'IN':'OUT')+' · '+size+' bytes max';
    }
    case 'reports':return reportLengths[chosen]+' bytes · '+(reportLengths[chosen]-1)+' after ID';
  }
}
