import type { Drawing } from './illustration.ts';

type Index=0|1|2;
type Value={name:string;type:'REG_SZ'|'REG_DWORD';data:string|number};
export function dataBytes(item:Value){
  return typeof item.data==='number'?4:2*(item.data.length+1);
}
const values:Value[]=[{name:'Mode',type:'REG_SZ',data:'Wide'},{name:'FontScale',type:'REG_DWORD',data:125}];
export const settingsKeys:ReadonlyArray<{label:string;children:string[];values:Value[]}>= [
  {label:'Settings',children:['Editor','Print'],values},
  {label:'Editor',children:[],values:[{name:'Font',type:'REG_SZ',data:'Mono'}]},
  {label:'Print',children:[],values:[]},
];
export function measureKey(index:Index){
  const key=settingsKeys[index];
  if(!key)throw Error('Unknown key in settings diagram');
  const names=key.values.map(v=>v.name.length);
  const sizes=key.values.map(dataBytes);
  return {...key,chars:Math.max(0,...names),bytes:Math.max(0,...sizes)};
}
export function enumerateSettings(reverse:boolean){
  return reverse?[...values].reverse():values;
}
export function registryView(chosen:Index,shared:boolean){
  const width=chosen===2?64:32;
  return {width,layout:shared?'Common':width===32?'Compact':'Wide',choice:chosen?'Explicit':'Default'};
}

export const templates=['%SHELF%: Maps','%shelf%: Atlas','%UNKNOWN%: Maps'] as const;
export function expandTemplate(chosen:Index,shelf:string){
  const original=templates[chosen];
  const end=original.lastIndexOf('%');
  const name=original.slice(0,end+1);
  const known=name.toUpperCase()==='%SHELF%';
  const rest=original.slice(end+1);
  const replacement=known?shelf:name;
  const output=replacement+rest;
  return {name,known,rest,replacement,output,size:output.length+1};
}
export const changes=[
  {key:'Editor',child:true,kind:'value',name:'Font'},
  {key:'Settings',child:false,kind:'value',name:'Mode'},
  {key:'Settings',child:false,kind:'name',name:'Layout'},
] as const;
export const watches=[
  {subtree:false,kind:'value'},
  {subtree:true,kind:'value'},
  {subtree:false,kind:'name'},
] as const;
export function firstMatch(chosen:Index){
  const watch=watches[chosen];
  const index=changes.findIndex(change=>change.kind===watch.kind&&(!change.child||watch.subtree));
  const result=changes[index];
  if(!result)throw Error('Example requires a matching change');
  return {change:index+1,name:result.name,watch};
}
export function settingsResult({scene,chosen}:Drawing<'settings'>){
  switch(scene){
    case 'view':{
      const {width,choice}=registryView(chosen,false);
      return choice+' · '+width+'-bit view';
    }
    case 'counts':{
      const key=measureKey(chosen);
      return key.children.length+' subkeys · '+key.values.length+(key.values.length===1?' value':' values')+' · '+
        (key.values.length?key.chars+' chars · '+key.bytes+' B':'empty');
    }
    case 'list':{
      const item=values[chosen];
      return item?item.name+' · '+item.name.length+' chars · '+dataBytes(item)+' B':'Enumeration complete';
    }
    case 'expand':return expandTemplate(chosen,'Books').output;
    case 'notify':{
      const match=firstMatch(chosen);
      return 'Change '+match.change+' · '+match.name;
    }
  }
}
