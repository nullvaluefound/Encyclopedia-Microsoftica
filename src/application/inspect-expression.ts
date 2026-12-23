import {fileGuide} from '../domain/content/file-open.ts';
import type {Atlas} from '../domain/atlas.ts';
import type {Range} from '../domain/simulation/recognizer.ts';
import type {GuideReading} from './code-guide.ts';
import {syntaxCues} from './syntax-guide.ts';

export type Inspection={
  step:'Call'|'Input';
  part:number;
  syntax:number;
  secondary:boolean;
  title:string;
  label:string;
  detail:string;
  range:Range;
};

const roles={input:'Input',output:'Output',both:'Input and output',unused:'Unused here'};

// Only a recognized draft has a mapping. Prefer editable literals inside
// arguments. A caret just past a word can still inspect that word.
export function inspectExpression(atlas:Atlas,reading:GuideReading,position:number,caret:boolean):Inspection|undefined {
  const {input,call,secondary,signature,fragment}=reading;
  const {text}=fragment;
  if(!Number.isInteger(position)||position<0||position>text.length)return;
  const lab=atlas.chapter?.lab;
  const guide=lab?.guide??fileGuide;
  const base={part:-1,syntax:-1,secondary:false};
  const expressions:Inspection[]=[];
  for(const field of [input,secondary]){
    if(!field)continue;
    const parameter=signature?.args.find(p=>p.range&&p.range.start<=field.range.start&&p.range.end>=field.range.end);
    const second=lab?.calculation&&'factor' in lab.calculation&&field===secondary?lab.calculation.factor:undefined;
    const limit=second??(field===input?lab?.calculation:undefined);
    const options=limit?limit.min+'–'+limit.max:!lab&&field===input?'Read or exclusive':'';
    expressions.push({...base,step:'Input',secondary:field===secondary,range:field.range,title:field.name,
      label:'Editable'+(options?' · '+options:''),detail:parameter?.note??guide.input});
  }
  expressions.push({...base,step:'Call',range:call.range,title:atlas.call,
    label:(lab?.helper?'Teaching helper':'Operation')+(signature?' · '+signature.guide.type:''),
    detail:signature?.guide.result??guide.result});
  for(const [part,arg] of (signature?.args??[]).entries()){
    if(!arg.range)continue;
    expressions.push({...base,step:'Call',part,title:arg.name,range:arg.range,
      label:'Argument '+(part+1)+' · '+roles[arg.flow],detail:arg.note});
  }
  for(const [syntax,item] of syntaxCues(fragment).entries()){
    expressions.push({...base,step:'Input',syntax,title:item.name,label:fragment.example.title+' syntax',
      detail:item.note,range:item.range});
  }
  const hit=expressions.find(({range})=>range.start<=position&&position<range.end);
  return hit??(caret?expressions.find(({range})=>range.end===position):undefined);
}
