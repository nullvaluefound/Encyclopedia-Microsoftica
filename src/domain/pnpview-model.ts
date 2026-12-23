import type {Drawing} from './illustration.ts';
export const deviceNames=['','Hub','Camera','Reader','Pen','Dock','Keyboard','Mouse','Display','Adapter'] as const;
export const deviceTree=[
  {parent:1,children:[2,3,4]},
  {parent:5,children:[6,7]},
  {parent:9,children:[8]},
] as const;
export const deviceStart={up:[2,6,8],first:[1,5,9],next:[2,3,6]} as const;
export const idSizes=[11,10,8] as const;
export const propertySizes=[14,12,20] as const;
export function relativeOf(current:number,direction:'up'|'first'|'next'){
  for(const {parent,children} of deviceTree){
    if(direction==='first'&&current===parent)return children[0];
    const position=children.findIndex(n=>n===current);
    if(position>=0){
      if(direction==='up')return parent;
      if(direction==='next')return children[position+1];
    }
  }
  return undefined;
}
export function bufferResult(property:boolean,available:number,length:number){
  if(property){
    const spare=available-2*(length+1);
    return spare<0?2*(length+1)+' bytes required':'Studio · '+(spare?spare+' bytes spare':'exact fit');
  }
  if(available>length)return length+' units + NUL · exact fit';
  return available+' units · '+(available===length?'no NUL':'prefix only');
}
export function pnpviewResult({scene,chosen}:Drawing<'pnpview'>){
  if(scene==='id')return bufferResult(false,idSizes[chosen],10);
  if(scene==='property')return bufferResult(true,propertySizes[chosen],6);
  const found=relativeOf(deviceStart[scene][chosen],scene);
  return found?deviceNames[found]+' · handle '+found:'';
}
