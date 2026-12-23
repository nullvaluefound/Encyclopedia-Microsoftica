import type {Drawing} from './illustration.ts';
export const levels=[4,3,5] as const;
export const categories=[3,1,2] as const;
export const fields=[1,0,2] as const;
export const metaCapacity=[640,256,768] as const;
export const etwBytes=(n:number)=>n+(n===1?' byte':' bytes');
export const maskText=(n:number)=>n.toString(2).padStart(2,'0');
export function passes(keyword:number,any:number,all:number){
  const overlaps=Boolean(keyword & any);
  const required=(keyword & all)===all;
  return {overlaps,required,allow:overlaps&&required};
}
export function drawingFields(stageBytes=1){
  return [
    {name:'Stage',size:stageBytes,offset:0},
    {name:'Frame',size:4,offset:stageBytes},
    {name:'Duration',size:8,offset:stageBytes+4},
  ] as const;
}
export function eventflowResult({scene,chosen}:Drawing<'eventflow'>){
  const field=drawingFields()[fields[chosen]];
  switch(scene){
    case 'levels':return levels[chosen]+(levels[chosen]<=4?' ≤ 4 · prepare':' > 4 · skip');
    case 'bits':return maskText(categories[chosen])+(passes(categories[chosen],3,2).allow?' · prepare':' · skip');
    case 'layout':return 'Offset '+field.offset+' · '+etwBytes(field.size);
    case 'metadata':{
      const spare=metaCapacity[chosen]-640;
      return spare<0?'640 needed · short by '+-spare:'640 used · '+(spare?spare+' spare':'exact fit');
    }
    case 'field':return field.name+' · '+etwBytes(field.size);
  }
}
