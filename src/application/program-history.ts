import type { Language, Range } from '../domain/simulation/recognizer.ts';

export type Revision={language:Language;text:string};
export type ProgramDraft=Revision&{past:Revision[];future:Revision[]};
export type Direction='undo'|'redo';

// Keep compact snapshots of this lab only. Both stacks together contain at
// most 40 revisions or 64 Ki characters, plus one in-flight 16 KiB edit.
function snapshot({text,language}:Revision){return {text,language};}

export function changeProgram(prior:ProgramDraft|undefined,starter:Revision,value:Revision):ProgramDraft{
  const last=prior??starter;
  if(value.text===last.text&&value.language===last.language)return prior??{...starter,past:[],future:[]};
  const past=[...(prior?.past.slice(-39)??[]),snapshot(last)];
  let size=0;
  for(let i=past.length-1;i>=0;i--){
    size+=past[i]?.text.length??0;
    if(size>65536){past.splice(0,i+1);break;}
  }
  return {...value,past,future:[]};
}

export function moveProgram(prior:ProgramDraft|undefined,direction:Direction):ProgramDraft|undefined{
  if(!prior)return;
  const {past,future}=prior;
  const to=direction==='undo'?past.at(-1):future.at(-1);
  if(!to)return;
  return direction==='undo'?
    {...to,past:past.slice(0,-1),future:[...future,snapshot(prior)]}:
    {...to,past:[...past,snapshot(prior)],future:future.slice(0,-1)};
}

// Keep the insertion point at the end of the restored change. The shared
// plain and enhanced editor contract uses UTF-16 offsets.
export function afterRevision(before:string,after:string):Range{
  let from=0;
  while(from<before.length&&before[from]===after[from])from++;
  let suffix=0;
  while(suffix<Math.min(before.length,after.length)-from&&before.at(-1-suffix)===after.at(-1-suffix))suffix++;
  let end=after.length-suffix;
  if(end>0&&end<after.length&&/[\ud800-\udbff]/.test(after.charAt(end-1))&&/[\udc00-\udfff]/.test(after.charAt(end)))end++;
  const prefix=after.slice(0,end);
  return {start:end,end,line:prefix.split('\n').length,column:end-prefix.lastIndexOf('\n')};
}
