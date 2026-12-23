import type { Atlas, Example } from '../domain/atlas.ts';
import { simulate, simulateLab } from '../domain/simulation/engine.ts';
import { withInput, withSharing } from '../domain/simulation/recognizer.ts';
import { readGuide, type GuideReading } from './code-guide.ts';

export type Trial = {
  value:string; factor?:string|undefined; label:string; index:number; text:string; reading:GuideReading;
  status:string; output:string; explanation:string; focus:string;
};

export function trial(atlas:Atlas,example:Example,draft:string,alternate?:string,factor?:string):Trial|undefined {
  const lab=atlas.chapter?.lab;
  const language=example.language;
  const primary=alternate===undefined?draft:lab?withInput(lab,language,draft,alternate)
    :alternate==='read'||alternate==='none'?withSharing(language,draft,alternate):undefined;
  const text=factor===undefined?primary:lab&&primary?withInput(lab,language,primary,factor,'factor'):undefined;
  if(!text)return;
  const reading=readGuide(atlas,example,text);
  if(!reading)return;
  const value=reading.argument;
  if(lab){
    const result=simulateLab(lab,language,text,atlas.model);
    if(!result.ok||!result.value.outcome)return;
    const {index,outcome}=result.value;
    const {status,output,explanation,focus}=outcome;
    return {text,reading,value,index,factor:result.value.ir.factor,label:lab.options[index]?.label??value,status,output,explanation,focus:'component.'+focus};
  }
  const result=simulate(language,text,atlas.model);
  if(!result.ok||!result.value.outcome)return;
  const {status,compatibleReader}=result.value.outcome;
  const allowed=compatibleReader==='permitted';
  return {text,reading,value,index:allowed?0:1,label:allowed?'Share read':'Exclusive',
    status,output:allowed?'Compatible reader allowed':'Compatible reader blocked',
    explanation:allowed?'A second reader that also allows the original read can open the file while the first handle stays open.':
      'The first handle excludes the second reader. Closing that handle ends this sharing restriction.',
    focus:atlas.explain('share').componentId};
}

export function choices(atlas:Atlas){
  return atlas.chapter?.lab.options.map(({value,label})=>({value,label})) ??
    [{value:'read',label:'Share read'},{value:'none',label:'Exclusive'}];
}

// Begin with a contrasting outcome when a preset offers one. Format-only
// edits and a changed file name must carry through to the comparison.
export function comparisonInput(atlas:Atlas,base:Trial){
  const changed=atlas.chapter?.lab.options.find(item=>item.value!==base.value&&item.status!==base.status);
  return changed?.value??choices(atlas).find(item=>item.value!==base.value)?.value??base.value;
}

export function differences(a:Trial,b:Trial){
  if(a.value===b.value&&a.factor===b.factor)return 'Both inputs match.';
  if(a.status!==b.status)return 'Different status';
  if(a.output!==b.output)return 'Same status, different output';
  return 'Same status and output';
}
