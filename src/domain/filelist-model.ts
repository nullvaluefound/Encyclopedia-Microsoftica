import type {Drawing} from './illustration.ts';

export const files=['Part10.txt','Part2.txt','Notes.txt','Map.png'] as const;
export const patterns=['*.txt','Map.png','*.wav'] as const;
export const names=[files[0],files[3],'README'] as const;
export const pairs=[[10,2],[2,10],[2,2]] as const;
export const matches=(index:number)=>index===0?files.slice(0,3):index===1?files.slice(3):[];
export function extension(name:string){
  const period=name.lastIndexOf('.');
  const position=period<0?name.length:period;
  return {position,suffix:name.slice(position)};
}
export const nameOrder=(x:number,y:number)=>x>y?'+1 · second name first':x<y?'−1 · first name first':'0 · same name';
export const kept=(count:number)=>count+(count===1?' name':' names')+' kept · search closed';
export function filelistResult({scene,chosen}:Drawing<'filelist'>){
  switch(scene){
    case 'first':{
      const item=matches(chosen)[0];
      return item?'Search open · '+item:'No handle · no match';
    }
    case 'next':{
      const item=matches(0)[chosen+1];
      return item?item+' · row '+(chosen+2):'End · 3 rows kept';
    }
    case 'extension':{
      const {position,suffix}=extension(names[chosen]);
      return 'Offset '+position+' · '+(suffix||'no extension');
    }
    case 'order':{
      const [x,y]=pairs[chosen];
      return nameOrder(x,y);
    }
    case 'close':return kept(chosen+1);
  }
}
