import type { Atlas, Example } from '../domain/atlas.ts';
import { readLab, recognize, type Range } from '../domain/simulation/recognizer.ts';
import type { Mark, Fragment } from './comparison.ts';
import { mapParameters, type MappedParameter } from '../domain/call-guide.ts';
import type { CallGuide } from '../domain/content/catalog-schema.ts';

export type GuideField={name:string; code:string; range:Range};
export type GuideReading={
  fragment:Fragment; input:GuideField; call:GuideField; secondary?:GuideField;
  argument:string; anchor:number; signature?:{guide:CallGuide;args:MappedParameter[]};
};

export function highlightArgument(reading:GuideReading,index:number){
  const item=reading.signature?.args[index];
  const source=reading.fragment;
  const range=item?.range;
  const field=range&&item?.code?{name:item.name,code:item.code,range}:reading.call;
  // A literal can be both an argument and the editable value. Keep the
  // original marks available when the learner exits this inspection.
  const fragment:Fragment=range?{...source,marks:[{...range,role:'argument'},...source.marks]}:source;
  return {field,fragment};
}

export function readGuide(atlas:Atlas,example:Example,text:string):GuideReading | undefined {
  const lab=atlas.chapter?.lab;
  const parsed=lab?readLab(lab,example.language,text):recognize(example.language,text);
  if(!parsed.ok)return;
  const anchor=atlas.events.findIndex(event=>event.componentId===atlas.labAnchor);
  if(anchor<0)return;
  const field=(name:string,range:Range)=>({name,range,code:text.slice(range.start,range.end)});
  const call=field(atlas.call,'ranges' in parsed?parsed.ranges.call:parsed.call);
  const primary='ranges' in parsed?field('Sharing',parsed.ranges.share):field(lab?.parameter??'Input',parsed.range);
  const calc=lab?.calculation;
  const secondary='ranges' in parsed?field('File name',parsed.ranges.path):parsed.factor&&calc&&'factor'in calc?
    field(calc.factor.name,parsed.factor):undefined;
  const argument='ranges' in parsed?parsed.value.share:parsed.ir.argument;
  const marks:Mark[]=[{...call.range,role:'call'},{...primary.range,role:'input'}];
  if(secondary)marks.push({...secondary.range,role:'input'});
  const guide=atlas.directory.catalog?.bindings[atlas.workflow.id.slice('workflow.'.length)];
  const args=guide&&mapParameters(guide,example.language,text,call.range);
  return {fragment:{example,text,marks},call,input:primary,...(secondary?{secondary}:{}),argument,anchor,
    ...(args&&guide?{signature:{guide,args}}:{})};
}

// A learner can add thousands of blank lines within the byte limit. Keep
// the guide small and preserve the actual line numbers and source offsets.
export function guideLines(fragment:Fragment,field:GuideField){
  const {text,marks}=fragment;
  const rows=text.split(/\r\n|\r|\n/);
  const length=16;
  const start=Math.max(0,Math.min(rows.length-length,field.range.line-1-5));
  let offset=0;
  const result=[];
  for(const [index,line] of rows.entries()){
    const end=offset+line.length;
    if(index>=start){
      const local=marks.filter(m=>m.start<end&&m.end>offset)
        .map(m=>({start:Math.max(0,m.start-offset),end:Math.min(line.length,m.end-offset),role:m.role}));
      result.push({line:index+1,current:index+1===field.range.line,
        fragment:{example:fragment.example,text:line,marks:local}});
    }
    if(index+1>=start+length)break;
    offset=end+(text[end]==='\r'&&text[end+1]==='\n'?2:1);
  }
  return {before:start,after:Math.max(0,rows.length-start-length),rows:result};
}
