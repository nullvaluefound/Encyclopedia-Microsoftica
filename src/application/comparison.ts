import type { Atlas, Example } from '../domain/atlas.ts';
import { readLab, recognize } from '../domain/simulation/recognizer.ts';
import { switchText, type State } from './workbench.ts';

export type Mark = { start:number; end:number; role:'call'|'input'|'argument'|'syntax' };
export type Fragment = { example:Example; text:string; marks:Mark[] };

export function annotated(atlas:Atlas, example:Example, text:string):Fragment | undefined {
  const marks:Mark[]=[];
  if(atlas.chapter) {
    const reading=readLab(atlas.chapter.lab,example.language,text);
    if(!reading.ok)return;
    marks.push({...reading.call,role:'call'},{...reading.range,role:'input'});
    if(reading.factor)marks.push({...reading.factor,role:'input'});
  } else {
    const reading=recognize(example.language,text);
    if(!reading.ok)return;
    const {call,path,share}=reading.ranges;
    marks.push({...call,role:'call'},{...path,role:'input'},{...share,role:'input'});
  }
  return {example,text,marks:marks.sort((a,b)=>a.start-b.start)};
}

// Reuse the same lossless mapping as the editor. A partially recognized
// draft can never be displayed as if it had a valid translation.
export function compareExamples(atlas:Atlas,state:State,id:string) {
  const source=atlas.example(state.study.context.exampleId);
  if(atlas.indexed.get(id)?.kind!=='language-example')return;
  const converted=switchText(atlas,state,id);
  if(!converted.ok || !converted.value)return;
  const original=annotated(atlas,source,state.draft);
  const other=annotated(atlas,atlas.example(id),converted.value);
  if(!original || !other)return;
  return {original,other};
}
