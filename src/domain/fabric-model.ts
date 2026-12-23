import type { Drawing } from './illustration.ts';

type Index=0|1|2;
export const addresses=[[192,0,2,17],[192,0,2,256],[198,51,100,8]] as const;
export const paths=['\\\\classroom.invalid\\books\\atlas.txt','C:\\Lessons\\atlas.txt','R:\\atlas.txt'] as const;
export const response=[{code:200,message:'OK'},{code:404,message:'Not Found'},{code:503,message:'Service Unavailable'}] as const;
export const groupStates=['Online','PartialOnline','Pending','Failed'] as const;
export const resourceStates=['Online','Offline','Pending','Failed'] as const;
export const displays=['Count','Primary','Virtual'] as const;
export const monitorWidth=1280;
export function addressBytes(chosen:Index){
  return addresses[chosen].map(octet=>octet>255?undefined:octet.toString(16).padStart(2,'0').toUpperCase());
}
export function filteredRecords(chosen:Index){
  return [chosen!==2,chosen!==1];
}
export function wiring(chosen:Index){
  return [true,true,chosen>=1,chosen===2];
}
export function fabricResult({scene,chosen}:Drawing<'fabric'>){
  if(scene==='condition')return 'ClusterGroup'+groupStates[chosen];
  if(chosen===3)return;
  switch(scene){
    case 'records':{
      const records=filteredRecords(chosen);
      const families=['IPv4','IPv6'].filter((_,i)=>records[i]);
      return families.length+(families.length===1?' candidate · ':' candidates · ')+families.join(' and ');
    }
    case 'address':{
      const bytes=addressBytes(chosen);
      return bytes.includes(undefined)?'Invalid IPv4 string':bytes.join(' ')+' · four bytes';
    }
    case 'mapping':return paths[chosen]+(chosen===2?' · mapped drive':'');
    case 'url':return response[chosen].code+' · '+response[chosen].message;
    case 'ports':{
      const [,,host,uplink]=wiring(chosen);
      return 'Two VMs'+(uplink?', host and physical uplink':host?' and host · no uplink':' only');
    }
    case 'display':return chosen===0?'2 monitors':(chosen*monitorWidth)+' px · '+(chosen===1?'primary':'virtual screen');
  }
}
