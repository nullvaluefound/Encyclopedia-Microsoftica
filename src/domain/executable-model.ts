import type {Drawing} from './illustration.ts';

export const binaries=[
  {name:'Viewer.exe',type:6,label:'64-bit program'},
  {name:'Helper.exe',type:0,label:'32-bit program'},
  {name:'Palette.dll',type:null,label:'DLL'},
] as const;

export const moduleName='C:\\Atlas\\Viewer.exe';
export const capacities=[20,19,12] as const;
export function modulePath(slots:number){
  const complete=slots>moduleName.length;
  return {complete,count:complete?moduleName.length:slots,text:moduleName.slice(0,slots-1)};
}

export const assets=[
  {id:101,type:'RCDATA',name:'Palette'},
  {id:102,type:'RCDATA',name:'Swatches'},
  {id:103,type:'Menu',name:'Canvas'},
] as const;
export const rawLengths=[12,6,8] as const;
export const countRecords=(size:number,record:number)=>({count:Math.floor(size/record),left:size%record});
export const versions=[[0x0003000a,0x0000003d],[0x00030009,0x005a0005],[0x0003000a,0x0000003e]] as const;
export const unpackVersion=(fields:readonly number[])=>fields.flatMap(dword=>[dword>>>16,dword&65535]);

export function executableResult({scene,chosen}:Drawing<'executable'>){
  switch(scene){
    case 'binary':{
      const file=binaries[chosen];
      return (file.type??'No type')+' · '+file.label;
    }
    case 'path':{
      const {complete,count}=modulePath(capacities[chosen]);
      return count+' returned · '+(complete?'complete':'truncated');
    }
    case 'lookup':{
      const resource=assets[chosen];
      return resource.type==='RCDATA'?'RCDATA '+resource.id+' · '+resource.name:'No RCDATA '+resource.id;
    }
    case 'bytes':{
      const size=rawLengths[chosen];
      const {count,left}=countRecords(size,3);
      return size+' B · '+count+' whole · '+left+' left';
    }
    case 'version':return unpackVersion(versions[chosen]).join('.');
  }
}
