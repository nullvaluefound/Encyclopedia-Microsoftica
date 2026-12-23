import type { Instruction, Program } from '../domain/content/catalog-schema.ts';
import type { Language } from '../domain/simulation/recognizer.ts';
import { formFor, listing, runProgram, type Execution, type ProgramFrame } from '../domain/simulation/program.ts';

export type Run=Extract<Execution,{ok:true}>;
export type Sample={language:Language;commands:Instruction[]};
export type LabRuns=Partial<Record<Program['id'],Sample[]>>;
export const savedRunCount=8;

function sameCommand(a:Instruction,b:Instruction){
  return a.op===b.op&&a.args.length===b.args.length&&a.args.every((v,k)=>v===b.args[k]);
}
export function sameSteps(a:Instruction[],b:Instruction[]){
  return a.length===b.length&&a.every((c,i)=>!!b[i]&&sameCommand(c,b[i]));
}

// Store only the literals accepted by the program recognizer. Snapshots,
// original lines, results and revision stacks never enter this list.
export function rememberRun(previous:Sample[]|undefined,run:Run,language:Language){
  const commands=run.ir.commands;
  const older=previous??[];
  const first=older[0];
  if(first&&language===first.language&&sameSteps(first.commands,commands))return older;
  const other=older.filter(p=>p.language!==language||!sameSteps(p.commands,commands));
  return [{commands,language},...other.slice(0,savedRunCount-1)];
}

export type Take={
  name:string;language:Language;run:Run;
  source:string;draft:boolean;
};
export function programTakes(program:Program,language:Language,draft:string,digest:string,previous:Sample[]){
  const takes:Take[]=[];
  function append(name:string,lang:Language,source:string,isDraft=false){
    const run=runProgram(program,lang,source,digest);
    if(run.ok)takes.push({name,language:lang,run,source,draft:isDraft});
  }
  append('Editor',language,draft,true);
  append('Starter',language,listing(program,language,program.starter));
  for(const [index,sample] of previous.entries()){
    append(index?'Recent '+(index+1):'Last run',sample.language,listing(program,sample.language,sample.commands));
  }
  append('Worked solution',language,listing(program,language,program.solution));
  return takes;
}
export function defaultPair(takes:Take[]){
  const right=takes.find(t=>t.draft)??takes.find(t=>t.name==='Last run')??takes.find(t=>t.name==='Starter');
  const left=takes.find(t=>t.name!=='Worked solution'&&t.name!=='Starter'&&t!==right&&
    right&&!sameSteps(t.run.ir.commands,right.run.ir.commands))??takes.find(t=>t.name==='Starter');
  return {left,right};
}

export type Moment={
  command:Instruction;
  call:Program['calls'][number];
  frame:ProgramFrame|undefined;
};

function moment(program:Program,take:Take,n:number):Moment|undefined{
  const command=take.run.ir.commands[n];
  if(!command)return;
  const call=formFor(program,command.op);
  if(!call)return;
  return {command,call,frame:take.run.timeline[n]};
}

export type Difference='call'|'input'|'reach'|'output'|'state';
export type Aligned={
  left:Moment|undefined;right:Moment|undefined;
  changes:Difference[];caption:string;
};

// All model snapshots contain only finite, bounded values. Compare all
// fields, including flags a particular board may omit. Record key order
// can vary between model transitions with identical data.
function sameState(a:unknown,b:unknown):boolean{
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const keys=Object.keys(a);
  return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&
    sameState((a as Record<string,unknown>)[k],(b as Record<string,unknown>)[k]));
}

function describe(left:Moment|undefined,right:Moment|undefined,changes:Difference[]){
  if(!left||!right)return 'Only '+(left?'A':'B')+' has a call at this position.';
  const a=left.frame,b=right.frame;
  if(!a&&!b)return 'Both sequences stopped before this call.';
  if(!a||!b)return 'Only '+(a?'A':'B')+' reached this call. Check where the other sequence stopped.';
  if(changes.includes('call'))return left.call.name+' in A and '+right.call.name+' in B occupy the same position.';
  if(changes.includes('input')){
    return left.call.fields.flatMap((field,i)=>{
      const x=left.command.args[i],y=right.command.args[i];
      return x===y?[]:[field.name+' changes from '+x+' to '+y+'.'];
    }).join(' ')+(changes.length===1?' The result and state still match.':'');
  }
  if(changes.includes('output')){
    return sameState(a.before,b.before)?
      'Same call and inputs, different results. Check the preceding sequence.':
      'Same call and inputs, different results. Compare the state before this call.';
  }
  if(changes.includes('state'))return 'The result matches. Earlier calls left different state behind.';
  if(!sameState(a.before,b.before))return 'The two states match again after this call.';
  return 'Both sequences reach the same result and state here.';
}

// Align by statement number, including the suffix after an early stop.
// Blank lines and language syntax do not change the meaning of a command.
export function alignRuns(program:Program,a:Take,b:Take):Aligned[]{
  return Array.from({length:Math.max(a.run.ir.commands.length,b.run.ir.commands.length)},(_,i)=>{
    const left=moment(program,a,i),right=moment(program,b,i);
    const changes:Difference[]=[];
    if(!left||!right||left.command.op!==right.command.op)changes.push('call');
    else if(!sameCommand(left.command,right.command))changes.push('input');
    const x=left?.frame,y=right?.frame;
    if(!!x!==!!y)changes.push('reach');
    if(x&&y){
      if(x.kind!==y.kind||x.answer!==y.answer)changes.push('output');
      if(!sameState(x.after,y.after))changes.push('state');
    }
    return {left,right,changes,caption:describe(left,right,changes)};
  });
}

export function tryChange(program:Program,take:Take,digest:string,index:number,command:Instruction){
  if(index<0||index>=take.run.ir.commands.length)return;
  const commands=take.run.ir.commands.slice();
  commands[index]=command;
  const source=listing(program,take.language,commands);
  const run=runProgram(program,take.language,source,digest);
  if(!run.ok)return {ok:false as const,issue:run.error};
  return {ok:true as const,take:{name:'Experiment',run,source,draft:false,language:take.language}};
}
