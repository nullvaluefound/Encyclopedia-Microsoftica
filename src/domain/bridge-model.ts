import type { Drawing } from './illustration.ts';

export type ContractIndex=0|1|2;
export const operationStates=['Started','Completed','Canceled','Error'] as const;
export const actions=['keep waiting','retrieve result','skip result','no successful result'] as const;
export const names=['IUnknown','IPreview','IExport'] as const;
export const typeNames=['Windows.Foundation.Uri','Example.Paper.ExtraTool'] as const;
export const libraries=['PaperView.dll','PrintGrid.dll'] as const;
export function obligation(kind:'apartment'|'contract',choice:ContractIndex,stage:number){
  const successful=kind==='apartment'?choice===0:choice!==2;
  const acquired=stage>=1&&successful;
  const balanced=stage===2&&acquired;
  const added=Number(acquired&&!balanced);
  return {acquired,balanced,added,total:1+added,successful};
}
export function rights(choice:ContractIndex,allow:number){
  const request=choice+1;
  const granted=request&allow;
  const missing=request&~allow;
  const wanted=request===3?2:1;
  const obtained=granted===3?2:Number(granted>0);
  return {request,granted,missing,wanted,obtained,ok:missing===0};
}
export function bridgeResult({scene,chosen}:Drawing<'bridge'>){
  if(scene==='operation')return operationStates[chosen]+' · '+actions[chosen];
  if(chosen===3)return;
  switch(scene){
    case 'apartment':return chosen===2?undefined:obligation('apartment',chosen,1).successful?
      'Compatible repeat · balance the call':'Incompatible model · no new initialization';
    case 'rights':{
      const {wanted,obtained}=rights(chosen,1);
      return ['View','Annotate','Combined'][chosen]+' · '+obtained+' of '+wanted+' rights granted';
    }
    case 'types':return chosen===2?undefined:chosen?'Use the fallback':'Use the feature';
    case 'mapping':return chosen===2?undefined:chosen?'No matching module':'Borrowed handle · count 1';
    case 'contract':return obligation('contract',chosen,1).successful?
      names[chosen]+' · 1 new reference':'No interface · 0 new references';
  }
}
