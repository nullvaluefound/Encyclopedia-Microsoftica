import type { Drawing } from './illustration.ts';

type Index=0|1|2;
const pieces={
  resolve:['note.txt','..\\Art\\map.png','\\readme.txt'],
  join:['Tiles\\.\\a.png','\\Art\\a.png','D:\\Art\\a.png'],
} as const;
export function buildPath(scene:'resolve'|'join',chosen:Index,base:'Lab'|'Desk'='Lab'){
  const input=pieces[scene][chosen];
  const initial=['C:',base,scene==='resolve'?'Notes':'Maps'];
  const fields=input.split('\\');
  const retained=fields[0]?.endsWith(':')?0:fields[0]===''?1:initial.length;
  const output=initial.slice(0,retained);
  const stages=[{label:retained===0?'New drive':retained===1?'Keep root':'Keep base',parts:output.slice()}];
  for(const item of fields){
    if(!item)continue;
    if(item==='..')output.pop();
    else if(item!=='.')output.push(item);
    stages.push({label:item,parts:output.slice()});
  }
  return {input,initial,stages,path:output.join('\\')};
}

export const roots=['C:\\','C:\\Lab\\Art\\','C:\\Lab\\Art\\Tiles\\'] as const;
export const volumes=['System','Art','Tiles'] as const;
export const files=['C:\\Lab\\Notes\\note.txt','C:\\Lab\\Art\\map.png','C:\\Lab\\Art\\Tiles\\a.png'] as const;
export function volumeWalk(chosen:Index){
  const names=files[chosen].split('\\');
  let index:Index=0;
  return names.map((item,i)=>{
    const prefix=names.slice(0,i+1).join('\\')+'\\';
    if(prefix===roots[1])index=1;
    if(prefix===roots[2])index=2;
    return {item,root:roots[index],volume:volumes[index],crossed:i>0&&prefix===roots[index]};
  });
}

export const paths=[roots[0],'D:\\',roots[1]] as const;
export function volumeName(index:Index){
  const suffix=index?'00A7':'0001';
  return {suffix,guid:'\\\\?\\Volume{57CDC352-AB49-48F2-A983-9E81663C'+suffix+'}\\',label:index?'Art':'System'};
}

export const capacities=[4,16,17] as const;
export function volumeList(available:number){
  const list=paths.slice(1);
  const chars=list.join('\0')+'\0\0';
  const required=chars.length;
  return {
    chars,required,missing:Math.max(0,required-available),
    items:list.length, visible:list.join('').length,
  };
}

export function pathsResult({scene,chosen}:Drawing<'paths'>){
  switch(scene){
    case 'resolve': {
      const {path}=buildPath(scene,chosen);
      return path+' · '+path.length;
    }
    case 'join':return buildPath(scene,chosen).path;
    case 'mount':return volumeWalk(chosen).at(-1)?.root;
    case 'guid':return paths[chosen]+' → …'+volumeName(chosen).suffix;
    case 'list': {
      const {items,missing,required}=volumeList(capacities[chosen]);
      return missing?missing+' short · need '+required:items+' paths · '+required+' copied';
    }
  }
}
