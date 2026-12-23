import type { Atlas, Example } from '../domain/atlas.ts';
import { fileGuide } from '../domain/content/file-open.ts';
import { highlightArgument, type GuideField } from './code-guide.ts';
import { trial } from './experiment.ts';
import { observe } from './step-values.ts';

export type Frame={
  kind:'input'|'argument'|'call'|'model'|'result';
  field:GuideField; title:string; detail:string;
  argument?:number; value?:string; role?:string;
};

const modes={input:'Input',output:'Output storage',both:'Input and output',unused:'Unused'};

// These are teaching steps for a validated call, not a language interpreter.
// Parameter order is for inspection, independent of evaluation order.
export function stepThrough(atlas:Atlas,example:Example,draft:string){
  const run=trial(atlas,example,draft);
  if(!run)return;
  const {reading}=run;
  const {signature,call,input,secondary}=reading;
  const lab=atlas.chapter?.lab;
  const guide=lab?.guide??fileGuide;
  const operands:Frame[]=[];
  let callEnd=call.range.end;
  for(const [index,arg] of (signature?.args??[]).entries()){
    if(!arg.range||!arg.code)continue;
    callEnd=Math.max(callEnd,arg.range.end);
    const {field}=highlightArgument(reading,index);
    operands.push({kind:'argument',argument:index,title:arg.name,field,
      role:modes[arg.flow],value:arg.code,detail:arg.note});
  }

  const before:Frame[]=[];
  const after:Frame[]=[];
  const fields=secondary?[input,secondary]:[input];
  fields.sort((a,b)=>a.range.start-b.range.start);
  for(const field of fields){
    const late=field.range.start>=callEnd;
    const destination=late?after:before;
    destination.push({kind:'input',title:field.name,field,detail:guide.input,value:field.code,
      role:late?'Application calculation':'Editable value'});
  }
  const operation:Frame={
    kind:'call',field:call,title:atlas.call,role:lab?.helper?'Teaching function':'Operation',
    detail:lab?.assumption??'The file already exists. The synchronous local open is allowed. A second reader requests access while the first handle remains open.',
    ...(signature?{value:signature.guide.type}:{}),
  };
  const processing:Frame={kind:'model',field:after.at(-1)?.field??call,title:'Work through the values',
    detail:guide.result};
  const finish:Frame={kind:'result',title:'Simulated result',field:processing.field,detail:run.explanation,value:run.output};
  const frames=[...before,...operands,operation,...after,processing,finish];
  return {run,frames,values:observe(lab,run),callAt:before.length+operands.length};
}

export type SessionSteps=NonNullable<ReturnType<typeof stepThrough>>;
