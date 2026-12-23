import type { Drawing } from './illustration.ts';

type Index=0|1|2;
export const messages=['WM_CHAR · a · U+0061','No character posted','WM_CHAR · space · U+0020'] as const;
export const keys=['0x41 · A','0x25 · Left','0x20 · Space'] as const;
export const folderPaths=['C:\\Profiles\\Learner\\Documents','D:\\Gallery'] as const;
export const modes=['Process control characters','Wrap at line end','Virtual terminal processing'] as const;
export const filters=['Text','Images','All files'] as const;
export const featureLevels=['9_3','10_1','11_0'] as const;
export const thresholds=['9_3','10_0','11_0'] as const;
export const styles=['basic','detail','rich'] as const;
export const formats=[
  {name:'CF_UNICODETEXT',availability:'supplied',label:'Unicode'},
  {name:'CF_TEXT',availability:'synthesized',label:'ANSI'},
  {name:'CF_HDROP',availability:'no file list',label:'File list'},
] as const;
export const restrictions=['Enabled · no block reported','DisabledForApplication','DisabledForUser','DisabledByGroupPolicy'] as const;
export const effects=['COPY','MOVE','LINK'] as const;
export function feedback(chosen:Index,moves=true){
  return chosen===2||chosen===1&&!moves?'NONE':effects[chosen];
}
export function messageQueue(remove:boolean,stage:number){
  const copy=stage>0;
  return {queued:!copy||!remove,copied:copy,dispatched:stage>1};
}
export function outputFlag(chosen:Index){
  const mask=1<<chosen;
  return {mask,value:3&mask};
}
export function graphicsTier(detected:Index,requested:Index){
  return {level:featureLevels[detected],threshold:thresholds[requested],available:detected>=requested};
}
export function desktopResult({scene,chosen}:Drawing<'desktop'>){
  if(scene==='notification')return restrictions[chosen];
  if(chosen===3)return;
  switch(scene){
    case 'queue':return chosen===2?undefined:'1 copied · '+Number(messageQueue(!!chosen,1).queued)+' still queued';
    case 'mask':{
      const {mask,value}=outputFlag(chosen);
      return '0x03 AND 0x0'+mask+' = '+value;
    }
    case 'folder':return chosen===2?undefined:folderPaths[chosen];
    case 'key':return messages[chosen];
    case 'feature':return featureLevels[chosen]+' · '+styles[chosen]+' rendering';
    case 'filters':return (chosen+1)+' · '+filters[chosen]+' · array position '+chosen;
    case 'clip':return formats[chosen].name+' · '+formats[chosen].availability;
    case 'effect':return 'DROPEFFECT_'+feedback(chosen);
  }
}
