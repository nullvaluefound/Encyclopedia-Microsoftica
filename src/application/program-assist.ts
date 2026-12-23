import type { Program } from '../domain/content/catalog-schema.ts';
import { listing, readProgram, runProgram, statement, type ProgramFrame } from '../domain/simulation/program.ts';
import type { Language } from '../domain/simulation/recognizer.ts';

export type Placement='append'|'before'|'replace';
export type Command=Program['calls'][number];
type Form={call:Command;values:number[]};

export function lineForm(program:Program,language:Language,line:string,fallback:Command):Form{
  const exact=readProgram(program,language,line);
  const parsed=exact.ok&&exact.ir.commands.length===1?exact.ir.commands[0]:null;
  if(parsed){
    const call=program.calls.find(c=>c.op===parsed.op);
    if(call)return {call,values:parsed.args};
  }
  const typed=line.trim().toLowerCase();
  const matches=typed&&program.calls.filter(c=>{
    const template=c.templates[language].toLowerCase();
    const name=c.name.toLowerCase();
    return name.startsWith(typed)||template.startsWith(typed)||typed.includes(name+'(');
  });
  const call=matches&&matches.length===1&&matches[0]||fallback;
  return {call,values:call.fields.map(field=>field.value)};
}

export function placeCall(text:string,selected:number,placement:Placement,code:string){
  const lines=text.split('\n');
  const index=Math.max(0,Math.min(lines.length-1,selected-1));
  const indent=lines[index]?.match(/^[\t ]*/)?.[0]??'';
  const trailing=lines.at(-1)??'';
  if(placement==='append'){
    if(trailing.trim())lines.push(code);
    else lines[lines.length-1]=trailing+code;
    return {text:lines.join('\n'),line:lines.length};
  }
  if(placement==='before')lines.splice(index,0,indent+code);
  else lines[index]=indent+code;
  return {text:lines.join('\n'),line:index+1};
}

export function previewCall(program:Program,language:Language,text:string,selected:number,mode:Placement,call:Command,values:number[]){
  const code=statement(call,language,values);
  const proposal=placeCall(text,selected,mode,code);
  const result=runProgram(program,language,proposal.text,'preview');
  const frame=result.ok?result.timeline.find(item=>item.range.line===proposal.line):undefined;
  const ending=result.ok?result.timeline.at(-1):undefined;
  return {proposal,code,result,frame,ending};
}

export function previewNote(frame:ProgramFrame,ending:ProgramFrame|undefined){
  if(frame.kind==='stopped')return 'This call stops the simulation.';
  if(ending?.kind==='stopped')return 'Later stop on line '+ending.range.line+' · '+ending.note;
  return frame!==ending?'The following calls can still be reached.':'This would be the final call.';
}

export type Filter='all'|'unfinished'|'drafts'|'complete';
type Draft={text:string;language:Language};
export function programRows(programs:Program[],goals:Partial<Record<string,true>>|undefined,
  drafts:Partial<Record<string,Draft>>,query:string,filter:Filter){
  const words=query.normalize('NFKC').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return programs.flatMap((program,index)=>{
    const done=!!goals?.['workflow.'+program.id];
    const draft=drafts[program.id];
    const changed=!!draft&&draft.text!==listing(program,draft.language,program.starter);
    if(filter==='drafts'&&!changed||filter==='unfinished'&&done||filter==='complete'&&!done)return [];
    const names=[...new Set(program.calls.map(call=>call.name))];
    const key=[program.id,program.title,program.description,program.goal,...names,...program.calls.map(call=>call.label)]
      .join(' ').normalize('NFKC').toLowerCase();
    if(!words.every(word=>key.includes(word)))return [];
    return [{program,index,names,done,changed}];
  });
}

// Completion proposes only reviewed, complete statements. Arbitrary lines,
// full valid calls and lines with values are never silently rewritten.
export function suggestions(program:Program,language:Language,text:string,line:number){
  const lines=text.split('\n');
  if(lines.length>48||!Number.isInteger(line)||line<1||line>lines.length)return [];
  const source=lines[line-1]??'';
  if(source.length>300||/[^\t -~]/.test(source))return [];
  const typed=source.trim().toLowerCase();
  if(typed.length<2||readProgram(program,language,source).ok)return [];
  const indent=source.match(/^[ \t]*/)?.[0]??'';
  const prefix=lines.slice(0,line-1).join('\n');
  const base=prefix.length+(line===1?0:1)+indent.length;
  return program.calls.flatMap(call=>{
    const code=statement(call,language);
    const name=call.name.toLowerCase();
    const stub=code.slice(0,code.indexOf(call.name+'(')+call.name.length+1).toLowerCase();
    if(!(name+'(').startsWith(typed)&&!stub.startsWith(typed)&&!call.label.toLowerCase().startsWith(typed))return [];
    const proposal=placeCall(text,line,'replace',code);
    const parsed=readProgram(program,language,proposal.text);
    if(!parsed.ok&&['TOKENS','LINES','SIZE','LIMIT'].includes(parsed.error.code))return [];
    const field=call.fields[0];
    const at=field?call.templates[language].indexOf('@0'):code.length;
    const start=base+at;
    return [{call,code,proposal,selection:{line,start,end:start+(field?String(field.value).length:0),column:indent.length+at+1}}];
  });
}
export type Suggestion=ReturnType<typeof suggestions>[number];
