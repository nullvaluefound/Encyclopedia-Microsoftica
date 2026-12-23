import type {Drawing} from './illustration.ts';
export const inputTypes=['String','Int32','Int32'] as const;
export const sampleTypes=['String','Int32','Boolean'] as const;
export const sampleValues=['Atlas','42','False'] as const;
export const noteNames=['Title','Pages','Price'] as const;
export const noteValues=['Atlas','42',null] as const;
export const psBatches=[['A','B'],[],['C']] as const;

export function psviewResult({scene,chosen}:Drawing<'psview'>){
  const count=psBatches[chosen].length;
  switch(scene){
    case 'wrap':return (chosen===2?'Reused':'New')+' · '+inputTypes[chosen];
    case 'base':{
      const index=([1,0,2] as const)[chosen];
      return sampleTypes[index]+' · '+sampleValues[index];
    }
    case 'find':return noteNames[chosen]+' · '+(noteValues[chosen]??'no member');
    case 'count':return count+' buffered · '+(chosen===0?'0':'2')+' consumed';
    case 'drain':return (count?psBatches[chosen].join(', '):'Empty')+' · 0 remain';
  }
}
