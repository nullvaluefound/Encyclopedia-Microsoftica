import type { Drawing } from './illustration.ts';

export const definitions=['Atlas_Item','Atlas_Reading','Atlas_Sample'] as const;
export const fields=['Tag','DelayMs','Caption'] as const;
export const qualifiers=['Units · milliseconds','MinValue · 0','MaxValue · 500'] as const;
export const samples=[{tag:'A',delay:50},{tag:'B',delay:125},{tag:'C',delay:250}] as const;
export const limits=[0,125,500] as const;
export const amounts=[1,2,4] as const;
export const where=(threshold:number)=>samples.filter(sample=>sample.delay>=threshold);
export function nextBatch(amount:number,position:number){
  const rows=samples.slice(position,position+amount);
  const next=position+rows.length;
  const status=rows.length<amount?'WBEM_S_FALSE':'WBEM_S_NO_ERROR';
  return {rows,status,remaining:samples.length-next,next};
}
export function instrumentResult({scene,chosen}:Drawing<'instrument'>){
  switch(scene){
    case 'names':return ['3 names · '+fields.join(', '),'1 name · Caption','1 name · Tag'][chosen];
    case 'origin':return definitions[chosen]+[' · 2 levels up',' · 1 level up',' · local'][chosen];
    case 'qualifiers':return qualifiers[chosen];
    case 'query':{
      const kept=where(limits[chosen]);
      return kept.length+' matches · '+(kept.length?kept.map(row=>row.tag).join(', '):'empty set');
    }
    case 'batch':{
      const batch=nextBatch(amounts[chosen],0);
      return batch.rows.length+' returned · '+batch.rows.map(row=>row.tag).join(', ')+' · '+batch.remaining+' left';
    }
  }
}
