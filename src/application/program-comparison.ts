import type { Program } from '../domain/content/catalog-schema.ts';
import type { Language } from '../domain/simulation/recognizer.ts';
import { statement,type ProgramFrame } from '../domain/simulation/program.ts';
import type { Mark } from './comparison.ts';
import { languageCues } from './syntax-guide.ts';

type Command=Program['calls'][number];
export function compareStatement(call:Command,language:Language,values:readonly number[]){
  const text=statement(call,language,values);
  const marks:Mark[]=[];
  const start=text.indexOf(call.name+'(');
  if(start>=0)marks.push({start,end:start+call.name.length,role:'call'});
  const template=call.templates[language];
  let shift=0;
  for(let i=0;i<values.length;i++){
    const index=template.indexOf('@'+i);
    if(index<0)continue;
    const digits=String(values[i]).length;
    marks.push({start:index+shift,end:index+shift+digits,role:'input'});
    shift+=digits-2;
  }
  const cue=languageCues(language,text).find(entry=>
    marks.every(mark=>mark.start>=entry.range.end||mark.end<=entry.range.start));
  return {text,marks,cue};
}

// Language changes rebuild the recognized form without blank lines or
// indentation. Keep a selection attached to the same command by ordinal.
export function translatedLine(frames:readonly ProgramFrame[],at:number,selected:number){
  if(frames[at])return at+1;
  const index=frames.findIndex(f=>f.range.line>=selected);
  return index<0?Math.max(1,frames.length):index+1;
}
