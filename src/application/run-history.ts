import type { Atlas } from '../domain/atlas.ts';
import type { LabResult, Simulation } from '../domain/simulation/engine.ts';
import { trial } from './experiment.ts';

export const capacity=12;
export type RunInputs={value:string;factor?:string|undefined};
export type RecordedRun=RunInputs & {exampleIds:string[]};
export type History=Record<string,RecordedRun[]>;

// Only published options or validated integers enter this tab-scoped list.
// In the file lesson the exercise compares sharing modes, never file names.
export function remember(history:History,id:string,exampleId:string,result:LabResult|Simulation):History {
  if(!result.outcome)return history;
  const {ir}=result;
  const value='share'in ir?ir.share:ir.argument;
  const factor='factor'in ir?ir.factor:undefined;
  const rows=history[id]??[];
  const match=rows.find(row=>row.value===value&&row.factor===factor);
  const exampleIds=[exampleId,...match?.exampleIds.filter(item=>item!==exampleId)??[]];
  const entry:RecordedRun=factor===undefined?{value,exampleIds}:{value,factor,exampleIds};
  return {...history,[id]:[entry,...rows.filter(row=>row!==match)].slice(0,capacity)};
}

export function replay(atlas:Atlas,exampleId:string,draft:string,row:RecordedRun){
  const example=atlas.example(exampleId);
  const run=trial(atlas,example,draft,row.value,row.factor);
  if(run?.value===row.value && run.factor===row.factor)return run;
  return undefined;
}
