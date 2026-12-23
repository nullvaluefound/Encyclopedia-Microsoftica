import type { Drawing } from './illustration.ts';
type Index=0|1|2;

export const modules=[
  {name:'Viewer',version:[1,0,0,0],context:'Default'},
  {name:'Maps',version:[2,4,7,1],context:'Preview'},
  {name:'Maps',version:[2,4,9,0],context:'Print'},
] as const;
export const versionFields=['Major','Minor','Build','Revision'] as const;
export const objects=['Brush','Page','Palette'] as const;
export const scopes=[0,0,1,0,2] as const;
export const batches=[512,320,192] as const;
export const checkpoints=[1024,1536,1856,2048] as const;

export function afterCollection(generation:Index,scope:Index,reachable:boolean){
  if(generation>scope)return {generation,action:'Outside this collection'};
  if(!reachable)return {generation:null,action:'Reclaimed'};
  return {generation:Math.min(generation+1,2),action:generation<2?'Promoted':'Retained'};
}

export function countsAt(events:number){
  const included=scopes.slice(0,events);
  return ([0,1,2] as const).map(generation=>included.filter(scope=>scope>=generation).length);
}

export function intervalBytes(chosen:Index){
  const allocated=checkpoints[3]-checkpoints[chosen];
  const reachable=chosen<=1?batches[1]:0;
  return {allocated,reachable,unreachable:allocated-reachable};
}

export function managedResult({scene,chosen}:Drawing<'managed'>){
  const assembly=modules[chosen];
  const version=assembly.version.join('.');
  switch(scene){
    case 'version':return assembly.name+' · '+version;
    case 'context':return assembly.name+(chosen?' '+version:'')+' → '+assembly.context;
    case 'promotion':return objects[chosen]+' · generation '+chosen;
    case 'counts':{
      const count=countsAt(scopes.length)[chosen];
      return count+' collection'+(count===1?'':'s')+' · generation '+chosen;
    }
    case 'bytes':return intervalBytes(chosen).allocated+' bytes allocated';
  }
}
