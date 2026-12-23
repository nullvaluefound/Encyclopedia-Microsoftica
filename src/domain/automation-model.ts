import type { Drawing } from './illustration.ts';

export const controlProperties=['Name','AutomationId','IsEnabled'] as const;
export const patterns=[
  ['Checkbox','Toggle','CurrentToggleState','Indeterminate'],
  ['List item','SelectionItem','CurrentIsSelected','True'],
  ['Progress','RangeValue','CurrentValue','35'],
] as const;
export const toggles=['Off','On','Indeterminate'] as const;
export const layers=[
  {name:'Roads',selected:true},
  {name:'Water',selected:false},
  {name:'Parks',selected:true},
] as const;
type Index=0|1|2;

export function properties(french:boolean){
  return [french?'Enregistrer':'Save','saveAction','true'] as const;
}
export function progressRange(chosen:Index,zero:boolean){
  const min=20;
  const max=80;
  const raw=([20,35,80] as const)[chosen];
  const start=zero?0:min;
  const width=max-min;
  const offset=raw-min;
  return {start,end:start+width,position:start+offset,width,offset,percent:100*offset/width};
}
export function checkboxState(chosen:Index){
  const roads=chosen!==0;
  const parks=chosen===1;
  const state=roads!==parks?2:roads?1:0;
  return {roads,parks,state,name:toggles[state]};
}
export function automationResult({scene,chosen}:Drawing<'automation'>){
  switch(scene){
    case 'property':return (chosen===2?'VT_BOOL':'VT_BSTR')+' · '+properties(false)[chosen];
    case 'pattern':return patterns[chosen][0]+' · '+patterns[chosen][1];
    case 'toggle':{
      const {name,state}=checkboxState(chosen);
      return name+' · '+state;
    }
    case 'selection':return layers[chosen].name+' · '+layers[chosen].selected;
    case 'range':{
      const {percent,position}=progressRange(chosen,false);
      return position+' · '+percent+'% complete';
    }
  }
}
