import type { Drawing } from './illustration.ts';

type Demo=Drawing<'controls'>;
export const references=['Panel','Button','Rectangle'] as const;
export const listeners=['Save','Panel','Window'] as const;
export const modes=['OneWay','OneTime','TwoWay'] as const;
export const handles=['Label','Form','None'] as const;
export const callers=['UI','Background'] as const;
export type BindingMode=typeof modes[number];

export function controlTree(logical:boolean){
  const template=logical?[{name:'Save',parent:1}]:[
    {name:'Border',parent:1},{name:'Presenter',parent:3},
  ];
  return [{name:references[0],parent:-1},{name:references[1],parent:0},
    {name:references[2],parent:0},...template];
}

export function visualChildren(item:number,logical=false){
  return controlTree(logical).filter(v=>v.parent===item).map(v=>v.name);
}

export function widths(chosen:Demo['chosen'],scale:number) {
  const slot=240;
  const inset=([0,60,12] as const)[chosen];
  const width=slot-inset*2;
  return {slot,width,inset,px:width*scale/100,slotPx:slot*scale/100};
}

export function affinity(caller:typeof callers[number],handle:typeof handles[number]) {
  if(handle==='None')return {required:false,reason:'no handle found',decision:'Wait for initialization on the UI thread.'};
  return caller==='UI'?
    {required:false,reason:'owner thread',decision:'Apply the change on the owner thread.'}:
    {required:true,reason:'use owner thread',decision:'Post the update to the UI thread.'};
}

export function bindingPhases(mode:BindingMode,edit='Sent'){
  const notify=mode!=='OneTime',commit=mode==='TwoWay';
  return [
    {id:'Connect',source:'Draft',field:'Draft',flow:'right',detail:'The field reads the initial value.'},
    {id:'Notify',source:'Ready',field:notify?'Ready':'Draft',flow:notify?'right':'none',
      detail:notify?'A notification refreshes the field.':'The source changed after the initial read.'},
    {id:'Commit',source:commit?edit:'Ready',field:edit,flow:commit?'left':'none',
      detail:commit?'The edit reaches the writable source.':'The edit stays in the field.'},
  ] as const;
}

export function controlResult({scene,chosen}:Demo){
  switch(scene) {
    case 'visual': {
      const children=visualChildren(chosen);
      return children.length+' · '+(children.join(' and ')||'no children');
    }
    case 'arrange': {
      const width=widths(chosen,100).width;
      return width+' DIPs · '+['full slot','half the slot','inset'][chosen];
    }
    case 'callback':return listeners[0]+' · sender '+listeners[chosen];
    case 'affinity': {
      const {required,reason}=affinity(chosen===0?'UI':'Background',handles[chosen]);
      return (required?'True':'False')+' · '+reason;
    }
    case 'binding': {
      const mode=modes[chosen];
      const [,notification,commit]=bindingPhases(mode);
      return mode+' · '+notification.field+' → '+commit.source;
    }
  }
}
