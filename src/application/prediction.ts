import type { Atlas } from '../domain/atlas.ts';
import type { Language } from '../domain/simulation/recognizer.ts';
import { choices,trial,type Trial } from './experiment.ts';

// All choices are checked alternatives in the same scenario. The list
// stays in the same order for every language and input, so it can also
// teach that the contract is independent of the language binding.
export function predictionSet(path:Atlas,language:Language) {
  const sample=path.records.languageExamples.find(e=>e.language===language);
  if(!sample)return;
  const base=path.examples[sample.id];
  if(!base)return;
  const cases:Trial[]=[];
  for(const {value,label} of choices(path)){
    const item=trial(path,sample,base,value);
    if(!item||item.value!==value||item.label!==label||!path.indexed.has(item.focus))return;
    cases.push(item);
  }
  if(cases.length<2||new Set(cases.map(c=>c.output)).size!==cases.length)return;
  const practice=path.directory.catalog?.practice[path.workflow.id.slice(9)];
  const first=cases.find(c=>c.value===practice?.answer)??cases.at(-1);
  if(!first)return;
  const answers=cases.slice().sort((a,b)=>a.output<b.output?-1:a.output>b.output?1:0);
  return {sample,first,cases,answers};
}

export type Predictions=ReadonlyMap<string,string>;

export function checkPredictions(cases:Trial[],current:Trial,answers:Predictions){
  const index=cases.indexOf(current);
  const after=[...cases.slice(index+1),...cases.slice(0,index+1)];
  const missed=(item:Trial)=>answers.has(item.value)&&answers.get(item.value)!==item.value;
  const fresh=after.find(item=>!answers.has(item.value));
  const review=after.find(missed);
  const done=cases.filter(item=>answers.get(item.value)===item.value).length;
  return {done,total:cases.length,next:fresh??review,review:!fresh&&!!review};
}

// Two scenarios can report the same byte count with different meanings.
// Preserve the simulator's output and name the kind of transfer as well.
export function predictionQualifier(path:Atlas,item:Trial){
  return path.chapter?.lab.calculation?.kind==='read'?
    (item.status==='Short read'?'Short read':'Full read'):'';
}
