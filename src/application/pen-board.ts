import type {Instruction,Program} from '../domain/content/catalog-schema.ts';
import {listing,maxCalls,readProgram,statement,type Point,type ProgramFrame} from '../domain/simulation/program.ts';
import type {Language} from '../domain/simulation/recognizer.ts';

export const gridMax=8;
export const origin:Point={x:0,y:0};
export type PenAction='move'|'line'|'position';

const line=(x:number,y:number):Instruction=>({op:'line',args:[x,y]});
const move=(x:number,y:number):Instruction=>({op:'move',args:[x,y]});
const read:Instruction={op:'position',args:[]};
export const drawings=[
  {name:'House',calls:[move(1,4),line(4,1),line(7,4),line(7,7),line(1,7),line(1,4),line(7,4),
    move(3,7),line(3,5),line(5,5),line(5,7),read]},
  {name:'Star',calls:[move(4,0),line(6,8),line(0,3),line(8,3),line(2,8),line(4,0),read]},
  {name:'Spiral',calls:[move(0,0),line(8,0),line(8,8),line(0,8),line(0,2),line(6,2),line(6,6),line(2,6),line(2,4),line(4,4),read]},
];

export function moveCursor(point:Point,key:string):Point|undefined{
  switch(key){
    case 'ArrowLeft':return {...point,x:Math.max(0,point.x-1)};
    case 'ArrowRight':return {...point,x:Math.min(gridMax,point.x+1)};
    case 'ArrowUp':return {...point,y:Math.max(0,point.y-1)};
    case 'ArrowDown':return {...point,y:Math.min(gridMax,point.y+1)};
    case 'Home':return {...point,x:0};
    case 'End':return {...point,x:gridMax};
  }
}

export function nearestPoint(x:number,y:number,width:number,height:number):Point|undefined{
  if(![x,y,width,height].every(Number.isFinite)||width<=0||height<=0||x<0||x>width||y<0||y>height)return;
  const snap=(n:number,span:number)=>Math.min(gridMax,Math.floor(n*(gridMax+1)/span));
  return {x:snap(x,width),y:snap(y,height)};
}

export function penInstruction(op:PenAction,{x,y}:Point):Instruction{
  return op==='position'?read:op==='move'?move(x,y):line(x,y);
}

type Outcome={text:string;at:number}|{problem:string};

// Edit the selected range only. Preserve blank lines, indentation and the
// learner's spelling on every untouched line. Reparse the actual result.
export function putPenCall(program:Program,language:Language,text:string,step:Instruction,replaceAt?:number):Outcome{
  const form=program.calls.find(item=>item.op===step.op);
  if(program.model!=='pen'||!form||form.fields.length!==step.args.length||
    step.args.some((n,i)=>!Number.isInteger(n)||n<(form.fields[i]?.min??0)||n>(form.fields[i]?.max??-1))){
    return {problem:'Choose a published pen call and coordinates from 0 to 8.'};
  }
  const prior=readProgram(program,language,text);
  if(!prior.ok&&prior.error.code!=='EMPTY')return {problem:'Fix the highlighted code before drawing.'};
  const count=prior.ok?prior.ir.commands.length:0;
  if(replaceAt===undefined&&count>=maxCalls)return {problem:'All 16 calls are in use. Replace a step or remove one in the editor.'};
  const next=statement(form,language,step.args);
  let target:string;
  if(replaceAt!==undefined){
    const range=prior.ok&&prior.ranges[replaceAt];
    if(!range)return {problem:'Choose the step to replace.'};
    target=text.slice(0,range.start)+next+text.slice(range.end);
  }else{
    const last=text.slice(text.lastIndexOf('\n')+1);
    target=text+(last.trim()?'\n':'')+next;
  }
  const result=readProgram(program,language,target);
  if(!result.ok)return {problem:result.error.message+' '+result.error.action};
  return {text:target,at:replaceAt??count};
}

export function penTranslation(program:Program,language:Language,commands:Instruction[]){
  const value=listing(program,language,commands);
  const result=readProgram(program,language,value);
  if(!result.ok)return;
  return value;
}

export const showPoint=(point:Point)=>'('+point.x+', '+point.y+')';
export const penLabel=(frame:ProgramFrame)=>'Line '+frame.range.line+' · '+frame.call.name+' · '+showPoint(frame.after.pen);
