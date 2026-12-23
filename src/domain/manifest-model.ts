import type {Drawing} from './illustration.ts';

const notes='Atlas.Notes';
export const packageNames=[
  {name:notes,title:'Field Notes'},{name:'Atlas.Field',title:'Field Notes'},{name:notes,title:'Carnet'},
] as const;
export const versions=[[1,2,3,4],[1,2,256,4],[2,0,0,0]] as const;
export const processors=[
  {declaration:'x64',target:'X64',contents:'Program'},
  {declaration:'arm64',target:'ARM64',contents:'Program'},
  {declaration:'Absent',target:'NEUTRAL',contents:'Resources'},
] as const;
const a='k7m3pc9a2v5g0';
const b='b8n2rf7t4w6h0';
export const editions=[
  {name:notes,publisher:a,version:'1.0.0.0',cpu:'x64'},
  {name:notes,publisher:a,version:'2.0.0.0',cpu:'arm64'},
  {name:notes,publisher:b,version:'1.0.0.0',cpu:'x64'},
] as const;
export function family(index:0|1|2){
  return editions[index].name+'_'+editions[index].publisher;
}
export const applications=[
  {family:family(0),id:'Editor'},{family:family(0),id:'Viewer'},{family:family(2),id:'Editor'},
] as const;
export const word=(value:number)=>value.toString(16).padStart(4,'0');
export function packed(parts:readonly number[]){
  return parts.reduce((value,next)=>(value<<16n)+BigInt(next),0n);
}
export function manifestResult({scene,chosen}:Drawing<'manifest'>){
  const {name,title}=packageNames[chosen];
  const app=applications[chosen];
  switch(scene){
    case 'names':return name+' · '+title;
    case 'version':return '0x'+packed(versions[chosen]).toString(16).padStart(16,'0');
    case 'target':return 'APPX_PACKAGE_ARCHITECTURE_'+processors[chosen].target;
    case 'family':return family(chosen)+' · '+(chosen===0?'original':family(chosen)===family(0)?'same':'different');
    case 'app':return app.family+'!'+app.id;
  }
}
