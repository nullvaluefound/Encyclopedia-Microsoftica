import type {Drawing} from './illustration.ts';

type Picture=Drawing<'vmdata'>;
export const vmStates=[{code:2,name:'Running'},{code:4,name:'Shutting down'},{code:3,name:'Off'}] as const;
export const beats=[{code:2,name:'OK'},{code:12,name:'No contact'},{code:13,name:'Lost communication'}] as const;
export const cpus=[4,10000,80000] as const;
export const ram=[1024,2048,4096] as const;
export const runtime=[4,35,3072] as const;
export const properties={
  cpu:['VirtualQuantity','Reservation','Limit'],
  ram:['Reservation','VirtualQuantity','Limit'],
  summary:['NumberOfProcessors','ProcessorLoad','MemoryUsage'],
};
const ramKinds=['minimum','startup','maximum'];
export function vmdataResult({scene,chosen}:Picture):string{
  switch(scene){
    case 'state':
    case 'heartbeat':{
      const entry=(scene==='state'?vmStates:beats)[chosen];
      return entry.code+' · '+entry.name;
    }
    case 'cpu':{
      const value=cpus[chosen];
      return value+' · '+(chosen?value/1000+(chosen===1?'% reserved':'% cap'):'virtual processors');
    }
    case 'ram':return ram[chosen]+' MiB · '+ramKinds[chosen];
    case 'summary':return runtime[chosen]+([' · allocated processors','% · current CPU',' MB · current memory'] as const)[chosen];
  }
}
