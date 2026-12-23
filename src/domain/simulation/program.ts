import type { Instruction, Operation, Program } from '../content/catalog-schema.ts';
import { scan, type Diagnostic, type Language, type Range } from './recognizer.ts';
import { advanceFlow,beginFlow,type Flow } from './flows.ts';

export const sampleTime=[0,1,3] as const;
export const sampleCounts=[40,52,58] as const;
export const rectangles=['Empty','(10, 12) to (40, 42)','(70, 22) to (100, 52)','(10, 12) to (100, 52)'] as const;
export const slotNames=['NULL','A','B'] as const;
export const maxCalls=16;
export const deviceLabel=['','Hub','Camera','Reader','Pen'] as const;
export const wrapNames=['Whole words','Characters','No wrapping'] as const;
export const wrapLines=[['WINDOWS','NT'],['WIND','OWS ','NT'],['WINDOWS NT']] as const;
export const wrapWidths=[56,32,80] as const;
export const cardText='MICROSOFTICA';
export const records=['Key down','Key up','Resize'] as const;
export const captureSizes=[4,2] as const;
export const printWords=['Atlas','Notes'] as const;
export const pageLabels=['0','1','2','3'] as const;
type Posted='WM_KEYDOWN'|'WM_CHAR'|'Empty';
type Pattern=Program['calls'][number];
export type ProgramIR={schemaVersion:1;id:Program['id'];commands:Instruction[]};
type Parsed={ok:true;ir:ProgramIR;ranges:Range[]}|{ok:false;error:Diagnostic};

// Only literal matches to published forms are accepted. The two possible
// fields are bounded unsigned decimal literals. No name is ever resolved.
function matchStatement(call:Pattern,language:Language,line:string):Instruction|undefined{
  const template=call.templates[language];
  const args:number[]=[];
  let at=0;
  for(let i=0;i<template.length;i++){
    const c=template[i];
    if(c!=='@'){
      if(line[at]!==c)return;
      at++;
      continue;
    }
    if(template[++i]!==''+args.length)return;
    const field=call.fields[args.length];
    if(!field)return;
    const start=at;
    while(at<line.length&&at-start<2&&/[0-9]/.test(line[at]??''))at++;
    if(start===at||(at-start>1&&line[start]==='0'))return;
    const n=+line.slice(start,at);
    if(n<field.min||n>field.max)return;
    args.push(n);
  }
  if(at!==line.length||args.length!==call.fields.length)return;
  return {op:call.op,args};
}

export function statement(call:Pattern,language:Language,args?:readonly number[]){
  const template=call.templates[language];
  let line='';
  for(let i=0;i<template.length;i++){
    if(template[i]==='@'){
      const k=+(template[++i]??'');
      line+=args?.[k]??call.fields[k]?.value??'';
    }else line+=template[i];
  }
  return line;
}
export function formFor(program:Program,op:Operation) {
  for(const call of program.calls)if(call.op===op)return call;
  return undefined;
}
export function listing(program:Program,language:Language,commands:readonly Instruction[]){
  const result:string[]=[];
  for(const {op,args} of commands){
    const call=formFor(program,op);
    if(!call)return '';
    result.push(statement(call,language,args));
  }
  return result.join('\n');
}

export function readProgram(program:Program,language:Language,text:string):Parsed {
  const checked=scan(text);
  if(!Array.isArray(checked)&&checked.error.code!=='EMPTY'){
    const error=checked.error;
    return {ok:false,error:{...error,action:error.code==='TOKENS'?'Remove one or more calls to fit this language.':
      'Use the call palette to review the supported form. Each statement must fit on one line.'}};
  }
  const commands:Instruction[]=[],ranges:Range[]=[];
  let row=0,offset=0;
  while(offset<text.length){
    const base=offset;
    row++;
    while(offset<text.length&&text[offset]!=='\n')offset++;
    let start=base,end=offset;
    if(offset<text.length&&text[end-1]==='\r')end--;
    offset++;
    if(row>48)return {ok:false,error:{code:'LINES',line:row,column:1,start:base,end,
      message:'This program exceeds 48 lines.',action:'Remove blank lines or unused calls.'}};
    while(start<end&&(text[start]===' '||text[start]==='\t'))start++;
    while(end>start&&(text[end-1]===' '||text[end-1]==='\t'))end--;
    if(start===end)continue;
    const range={start,end,line:row,column:start-base+1};
    if(commands.length===maxCalls)return {ok:false,error:{...range,code:'LIMIT',
      message:'This lab accepts at most 16 calls.',action:'Remove a call before adding another.'}};
    const line=text.slice(start,end);
    let match:Instruction|undefined;
    for(const call of program.calls){
      const candidate=matchStatement(call,language,line);
      if(!candidate)continue;
      if(match)return {ok:false,error:{...range,code:'AMBIGUOUS',
        message:'This call matches two forms.',action:'Choose another published call.'}};
      match=candidate;
    }
    if(!match){
      for(const call of program.calls){
        if(line.includes(call.name)){
          let bounds='';
          for(const field of call.fields)bounds+=' '+field.name+' '+field.min+'–'+field.max+'.';
          return {ok:false,error:{...range,code:'FORM',message:'Check the call and its inputs.',
            action:'Use a form from the palette, for example '+statement(call,language)+bounds}};
        }
      }
      return {ok:false,error:{...range,code:'CALL',message:'Unrecognized statement.',
        action:'Use one call from the palette on each line, without comments or extra operations.'}};
    }
    commands.push(match);
    ranges.push(range);
  }
  if(row===48&&text.at(-1)==='\n'){
    return {ok:false,error:{code:'LINES',line:49,column:1,start:text.length,end:text.length,
      message:'This program exceeds 48 lines.',action:'Remove the last blank line.'}};
  }
  if(!commands.length)return {ok:false,error:{code:'EMPTY',line:1,column:1,start:0,end:0,
    message:'The program is empty.',action:'Add a call from the palette or restore the starter.'}};
  return {ok:true,ir:{schemaVersion:1,id:program.id,commands},ranges};
}

export type Point={x:number;y:number};
export type Segment={from:Point;to:Point};
export type Machine={
  flow:Flow|null;
  deviceAt:number;locks:number[];
  low:boolean;high:boolean;subscript:number;
  units:number;parts:number;progressMode:'Hidden'|'Normal'|'Paused';
  wrapMode:number;measured:boolean;
  pipe:string[];fragment:string;
  slot:number;freed:boolean;
  row:number;held:string[];
  original:boolean;views:number;
  pending:number;clip:number;
  sample:number;rate:number;
  offset:number;bytes:string;manual:boolean;automatic:boolean;permits:number;
  mode:'STA'|'MTA'|'None';depth:number;pen:Point;drawing:Segment[];
  queue:number;batch:string[];
  packet:number;borrowed:number;
  job:'Idle'|'Open'|'Submitted';sheet:'Closed'|'Blank'|'Atlas'|'Notes';printed:string[];
  blockA:number;blockB:number;checkedA:boolean;checkedB:boolean;
  nesting:number;deepest:number;
  pages:boolean[];span:number;fromPage:number;
  posted:Posted;currentMessage:Posted;translated:boolean;handled:string[];typed:string;
};
export type ProgramFrame={
  call:Pattern;range:Range;step:Instruction;after:Machine;before:Machine;
  answer:string;note:string;kind:'success'|'partial'|'timeout'|'refused'|'stopped';
};
export type Execution={ok:true;ir:ProgramIR;key:string;ranges:Range[];timeline:ProgramFrame[];won:boolean;stopped:boolean}
  |{ok:false;error:Diagnostic};

function closed(sides:Segment[]){
  if(sides.length!==3)return false;
  const [a,b,c]=sides;
  if(!a||!b||!c)return false;
  const start=a.from;
  if(start.x!==c.to.x||start.y!==c.to.y||a.to.x!==b.from.x||a.to.y!==b.from.y
    ||b.to.x!==c.from.x||b.to.y!==c.from.y)return false;
  return (a.to.x-start.x)*(b.to.y-start.y)!==(a.to.y-start.y)*(b.to.x-start.x);
}

// Snapshots share immutable input-independent state until a call changes it.
// A would-block or unmatched cleanup ends the illustration before that call.
export function runProgram(program:Program,language:Language,text:string,digest:string):Execution{
  const parsed=readProgram(program,language,text);
  if(!parsed.ok)return parsed;
  const initial:Machine={
    flow:beginFlow(program.model),
    deviceAt:2,locks:[1,2,1],low:false,high:false,subscript:-1,
    units:0,parts:0,progressMode:'Hidden',wrapMode:0,measured:false,
    pipe:['ATLAS','MAP'],fragment:'',slot:0,freed:false,row:0,held:[],
    original:true,views:0,pending:0,clip:0,sample:0,rate:0,
    offset:0,bytes:'',manual:false,automatic:false,permits:2,
    mode:'None',depth:0,pen:{x:0,y:0},drawing:[],queue:0,batch:[],
    packet:0,borrowed:0,job:'Idle',sheet:'Closed',printed:[],
    blockA:0,blockB:0,checkedA:false,checkedB:false,nesting:0,deepest:0,
    pages:[false,false,false,false],span:0,fromPage:0,
    posted:'WM_KEYDOWN',currentMessage:'Empty',translated:false,handled:[],typed:'',
  };
  const {ir,ranges}=parsed;
  const timeline:ProgramFrame[]=[];
  let prior=initial;
  let stopped=false,exhausted=false,rejected=false,conflict=false;
  let releasedBoth=false,restoredPage=false;
  let reentered=false,mutexTimeout=false;
  let flowGoal=false;
  for(const step of ir.commands){
    const call=formFor(program,step.op);
    const range=ranges[timeline.length];
    if(!call||!range)return {ok:false,error:{code:'CALL',line:1,column:1,start:0,end:0,
      message:'Could not map a call.',action:'Restore the starter to try again.'}};
    const [n=0,m=0]=step.args;
    const next={...prior};
    let kind:ProgramFrame['kind']='success';
    let answer='',note='';
    if(prior.flow){
      const change=advanceFlow(prior.flow,step,timeline.at(-1)?.step);
      next.flow=change.state;
      answer=change.answer;
      note=change.note;
      kind=change.kind;
      stopped=kind==='stopped';
      flowGoal=change.won;
    }else switch(step.op){
      case 'nodeParent':case 'nodeChild':case 'nodeNext':{
        const here=prior.deviceAt;
        const target=step.op==='nodeParent'?(here===1?0:1):step.op==='nodeChild'?(here===1?2:0):
          here===2||here===3?here+1:0;
        if(!target){
          stopped=true;
          note=step.op==='nodeNext'?'There is no next sibling in the illustrated branch.':
            step.op==='nodeParent'?'The parent of the hub is outside the illustrated branch.':'Only the hub has children in this snapshot.';
        }else{
          next.deviceAt=target;
          answer='CR_SUCCESS · '+deviceLabel[target]+' · handle '+target;
          note='Use the result of this query as the input to the next one. The cursor moved from '+deviceLabel[here]+' to '+deviceLabel[target]+'.';
        }
        break;
      }
      case 'pollLock':case 'dropLock':{
        const acquire=step.op==='pollLock';
        const depth=prior.locks[n]??0;
        if(n===2&&acquire){
          kind='timeout';answer='WAIT_TIMEOUT';
          note='Thread B owns this mutex. A zero timeout returns immediately without changing ownership.';
          mutexTimeout=true;
        }else if(!acquire&&(n===2||!depth)){
          kind='refused';answer='FALSE · not owned by A';
          note='A release requires ownership. This call leaves the mutex unchanged.';
          rejected=true;
        }else{
          const remaining=depth+(acquire?1:-1);
          next.locks=prior.locks.slice();
          next.locks[n]=remaining;
          if(n===0&&acquire&&depth)reentered=true;
          answer=(acquire?'WAIT_OBJECT_0':'TRUE')+' · '+(remaining?'A owns '+remaining+' level'+(remaining===1?'':'s'):'Free');
          note=acquire?(depth?'A already owns this mutex. This successful wait adds a matching release.':'The free mutex now belongs to A.'):
            remaining?'This release removed one level. A still owns the mutex.':'The last release makes the mutex available again.';
        }
        break;
      }
      case 'getLow':case 'getHigh':{
        if(step.op==='getLow')next.low=true;
        else next.high=true;
        answer='S_OK · '+(step.op==='getLow'?'lower bound 5':'upper bound 7');
        note=next.low&&next.high?'Both ends are valid. The number of positions is 7 − 5 + 1 = 3.':'The dimension number is one. The element indices have their own bounds.';
        break;
      }
      case 'arrayItem':{
        next.subscript=n;
        if(n<5||n>7){
          kind='refused';answer='DISP_E_BADINDEX';
          note='Index '+n+' is outside this array. Check both bounds before choosing an element.';
        }else{
          answer='S_OK · '+(n-4)*12;
          note='This element lies '+(n-5)+' positions from the start. The copy leaves the stored value intact.';
        }
        break;
      }
      case 'newText':case 'countText':case 'scanText':case 'freeText':{
        if(step.op==='newText'){
          if(prior.units){
            stopped=true;
            note='Release the live BSTR before overwriting your only pointer to it.';
          }else{
            next.units=n;
            answer='BSTR · '+2*n+' data bytes';
            note='The allocator copies '+n+(n===1?' unit':' units')+' and appends a separate null terminator.';
          }
        }else if(!prior.units){
          stopped=true;note='The teaching pointer has no live allocation. Copy the source before using this step.';
        }else if(step.op==='freeText'){
          next.units=0;answer='Released';
          note='The copy is no longer available. The original source remains intact.';
        }else if(step.op==='countText'){
          answer=prior.units+(prior.units===1?' unit':' units');
          note='Read the stored length. It excludes the trailing terminator and includes any embedded zero.';
        }else{
          answer='1 unit';
          note=prior.units===1?'The first zero is the appended terminator.':'The second position contains a zero. This scan stops at that position.';
        }
        break;
      }
      case 'jobCount':case 'pauseJob':case 'resumeJob':case 'hideJob':{
        const current=prior.progressMode;
        if(step.op==='jobCount'&&current!=='Paused'){
          next.progressMode='Normal';next.parts=n;
          note='The job reports '+n+' of 4. '+(n===4?'The full indicator stays up until explicitly dismissed.':'A determinate value shows the completed fraction.');
        }else if(step.op==='pauseJob'&&current==='Normal'){
          next.progressMode='Paused';
          note='TBPF_PAUSED keeps the current fraction and marks work as paused.';
        }else if(step.op==='resumeJob'&&current==='Paused'){
          next.progressMode='Normal';
          note='TBPF_NORMAL leaves the paused state. The job can now report another fraction.';
        }else if(step.op==='hideJob'){
          next.progressMode='Hidden';next.parts=0;
          note='TBPF_NOPROGRESS dismisses the indicator. This has no effect on the work itself.';
        }else{
          stopped=true;
          note=current==='Paused'?'Resume before another update in this exercise.':
            current==='Hidden'?'Show a determinate value before changing the state in this exercise.':'Pause the job before trying to resume it in this exercise.';
        }
        if(!stopped)answer='S_OK · '+next.progressMode+(next.progressMode==='Hidden'?'':' · '+next.parts*25+'%');
        break;
      }
      case 'setWrap':case 'textMetrics':{
        if(step.op==='setWrap'){
          next.wrapMode=n;next.measured=false;
          answer='S_OK · '+wrapNames[n];
          note='The layout policy is now '+wrapNames[n]+'. Query metrics again for the current line count and visible width.';
        }else{
          next.measured=true;
          const width=wrapWidths[prior.wrapMode]??0;
          const count=wrapLines[prior.wrapMode]?.length??0;
          answer='S_OK · '+count+(count===1?' line':' lines')+' · '+width+' DIPs';
          note=width>32?'The widest line extends '+(width-32)+' DIPs past the column edge.':'The longest visible line fits exactly. The width excludes trailing spaces.';
        }
        break;
      }
      case 'previewPipe':case 'readPiece':{
        const read=step.op==='readPiece';
        const head=prior.pipe[0]??'',left=head.slice(n);
        if(read&&!head){
          stopped=true;
          note='There is no next message. A blocking reader would wait for the connected writer.';
          break;
        }
        next.fragment=head.slice(0,n);
        if(read){
          next.pipe=prior.pipe.slice(1);
          if(left){
            next.pipe.unshift(left);
            kind='partial';
          }
        }
        answer=(read&&left?'FALSE · ERROR_MORE_DATA':'TRUE')+' · '+next.fragment.length+' bytes · '+(next.fragment||'empty');
        note=!read?'The pipe still holds '+prior.pipe.join('').length+' bytes. '+left.length+' bytes follow this preview in the first message.':
          left?'Keep the returned bytes. Read again to collect the rest of this same message.':
          'This read finished the message. Any next message stays separate.';
        break;
      }
      case 'slotRead':case 'slotSet':case 'slotError':case 'slotFree':{
        if(prior.freed){
          stopped=true;note='The TLS index was released. This exercise stops before another call.';
        }else if(step.op==='slotError'){
          if(timeline.at(-1)?.step.op!=='slotRead'){
            stopped=true;note='This exercise only checks the last error immediately after reading the slot.';
          }else{
            answer='ERROR_SUCCESS · 0';
            note=prior.slot?'The read succeeded. Its nonzero pointer already told you that.':'The previous read really did retrieve a null pointer.';
          }
        }else if(step.op==='slotSet'){
          next.slot=n;answer='TRUE · '+slotNames[n];
          note='The current thread now has this pointer at the same index.';
        }else if(step.op==='slotRead'){
          answer=slotNames[prior.slot]??'NULL';
          note=prior.slot?'The slot contains a pointer. This successful read clears the last error.':
            'A null result is ambiguous. Check the last error immediately.';
        }else{
          next.freed=true;
          answer='TRUE · Index released';
          note='The index can be reused. The prepared objects have independent owners.';
        }
        break;
      }
      case 'batchNext':case 'releaseRow':{
        if(step.op==='batchNext'){
          if(prior.held.join('')){
            stopped=true;note='Release each returned row before overwriting the output array.';
            break;
          }
          next.held=['A','B','C'].slice(prior.row,prior.row+n);
          next.row+=next.held.length;
          if(next.held.length<n)kind='partial';
          answer=(kind==='partial'?'WBEM_S_FALSE':'WBEM_S_NO_ERROR')+' · '+next.held.length+' returned';
          note=kind==='partial'?'The end was reached before filling the request. Process and release any rows that were returned.':
            'A full batch was delivered. Check another batch after releasing these rows.';
        }else if(!prior.held[n]){
          stopped=true;note='This slot has no outstanding row. Look at the returned count and any previous releases.';
        }else{
          next.held=prior.held.slice();
          next.held[n]='';
          answer='Released row '+prior.held[n];
          note='The enumerator position stays the same. The caller has finished using this row.';
        }
        break;
      }
      case 'getView':case 'keepView':case 'dropView':case 'dropOriginal':{
        if(step.op==='getView'){
          if(!prior.original||prior.views){
            stopped=true;
            note=prior.original?'Release the current view before reusing its output slot.':'The original pointer has already been released.';
          }else if(n===1){
            answer='E_NOINTERFACE · NULL';kind='refused';
            note='The object does not implement the second interface. No new reference is owed.';
          }else{
            next.views=1;answer='S_OK · View returned';
            note='The query included an AddRef on the returned interface.';
          }
        }else if(step.op==='dropOriginal'){
          if(!prior.original){stopped=true;note='The original pointer has already been released.';}
          else{
            next.original=false;answer='Original reference released';
            note=prior.views?'The queried view still holds a reference.':'The caller has no remaining reference.';
          }
        }else if(!prior.views){
          stopped=true;note='The caller has no view reference. Query for a supported interface first.';
        }else{
          next.views+=step.op==='keepView'?1:-1;
          answer=next.views+' view releases owed';
          note=next.views?'Each outstanding view reference must be released once.':'This caller has finished with the view.';
        }
        break;
      }
      case 'markRect':case 'readBounds':case 'openPaint':case 'closePaint':{
        if(step.op==='readBounds'){
          answer=prior.pending?'TRUE · '+rectangles[prior.pending]:'FALSE · Empty rectangle';
          note=prior.pending===3?'A single rectangle spans both dirty areas, including the clean strip between them.':
            prior.clip?'The pending region is empty even while the drawing clip remains active.':'Checking the rectangle leaves the update region alone.';
        }else if(step.op==='markRect'){
          if(prior.clip){stopped=true;note='Finish this paint before scheduling another one in this exercise.';}
          else{
            next.pending=prior.pending|(1<<n);
            answer='TRUE · Area '+n+' marked';
            note='This part of the client area needs repainting. Several calls can contribute to one update region.';
          }
        }else if(step.op==='openPaint'){
          if(!prior.pending){stopped=true;note='The example only delivers a paint message when an update is pending.';}
          else{
            next.clip=prior.pending;next.pending=0;
            answer='Drawing context · '+rectangles[next.clip];
            note='The drawing clip covers the dirty parts. The pending region is now empty.';
          }
        }else if(!prior.clip){
          stopped=true;note='There is no matching BeginPaint for this call.';
        }else{
          next.clip=0;
          answer='TRUE · Paint finished';
          note='EndPaint releases the drawing context used by the handler.';
        }
        break;
      }
      case 'takeSample':case 'showRate':{
        if(step.op==='takeSample'){
          if(prior.sample>=sampleCounts.length){
            stopped=true;note='All three fictional samples have been used. Restart to collect again.';
          }else{
            next.sample++;
            next.rate=0;
            answer='ERROR_SUCCESS · '+sampleCounts[prior.sample]+' at '+sampleTime[prior.sample]+' s';
            note=prior.sample?'This sample and the previous one are available for a rate calculation.':'One sample establishes a baseline. Collect again before formatting a rate.';
          }
        }else if(prior.sample<2){
          stopped=true;note='Collect two samples before formatting this rate counter.';
        }else{
          const i=prior.sample-1;
          const delta=(sampleCounts[i]??0)-(sampleCounts[i-1]??0);
          const seconds=(sampleTime[i]??0)-(sampleTime[i-1]??0);
          next.rate=delta/seconds;
          answer='ERROR_SUCCESS · '+next.rate+' events/s';
          note='The data status is valid. Divide '+delta+' events by '+seconds+(seconds===1?' second.':' seconds.');
        }
        break;
      }
      case 'packetCount':case 'acquirePacket':case 'releasePacket':{
        const size=captureSizes[prior.packet]??0;
        if(step.op==='releasePacket'){
          if(!prior.borrowed||n!==0&&n!==prior.borrowed){
            stopped=true;
            note=prior.borrowed?'Release zero or the entire '+prior.borrowed+'-frame packet.':'Get a nonempty packet before releasing it.';
          }else{
            next.borrowed=0;
            if(n)next.packet++;
            answer='S_OK · '+n+' frames consumed';
            note=n?'The packet has been consumed. Check the next packet size.':'The same packet remains available for the next GetBuffer.';
          }
        }else if(prior.borrowed){
          stopped=true;
          note='This exercise pairs each successful packet acquisition with a release before the next query.';
        }else if(step.op==='packetCount'){
          answer='S_OK · '+size+' frames';
          note=size?'The size query leaves this packet in place.':'No more packets are available in this example.';
        }else{
          next.borrowed=size;
          answer=size?'S_OK · '+size+' frames borrowed':'AUDCLNT_S_BUFFER_EMPTY';
          note=size?'Read the entire packet or return it unread.':'No packet was acquired. There is no release to make.';
        }
        break;
      }
      case 'beginDoc':case 'openPage':case 'pageLabel':case 'closePage':case 'finishDoc':{
        if(step.op==='beginDoc'&&prior.job==='Idle'){
          next.job='Open';
          answer='Job 17';
          note='This sample assigns the print job a positive job identifier. Add a page next.';
        }else if(prior.job!=='Open'||step.op==='beginDoc'){
          stopped=true;
          note=prior.job==='Idle'?'Start the print job first.':'The exercise allows exactly one print job. Check the print job boundaries.';
        }else if(step.op==='openPage'&&prior.sheet==='Closed'){
          next.sheet='Blank';
          answer='Page '+(prior.printed.length+1)+' open';
          note='Choose the label to draw on this page.';
        }else if(step.op==='pageLabel'&&prior.sheet==='Blank'){
          next.sheet=printWords[n]??'Blank';
          answer='Drawn · '+next.sheet;
          note='Five characters have been drawn on the open page. Finish it with EndPage.';
        }else if(step.op==='closePage'&&prior.sheet!=='Blank'&&prior.sheet!=='Closed'){
          next.printed=[...prior.printed,prior.sheet];
          next.sheet='Closed';
          answer='Page '+next.printed.length+' closed';
          note='This page is complete. Start another page or finish the print job.';
        }else if(step.op==='finishDoc'&&prior.sheet==='Closed'&&prior.printed.length){
          next.job='Submitted';
          answer='Job 17 · Submitted';
          note='The print job is complete. The model ends at submission.';
        }else{
          stopped=true;
          note=prior.sheet==='Closed'?'Open a new page before drawing or ending a page. Submit only after a completed page.':
            prior.sheet==='Blank'?'This exercise needs one label before the page closes.':'This page already has a label. End it before continuing.';
        }
        break;
      }
      case 'allocA':case 'allocB':case 'sizeA':case 'sizeB':case 'freeA':case 'freeB':{
        const first=step.op==='allocA'||step.op==='sizeA'||step.op==='freeA';
        const block=first?'A':'B';
        const size=first?prior.blockA:prior.blockB;
        const joint=prior.blockA===4&&prior.blockB===8;
        if(step.op==='allocA'||step.op==='allocB'){
          if(size){
            stopped=true;
            note='Slot '+block+' still owns a block. Free it before storing a new allocation here.';
          }else{
            if(first)next.blockA=n;else next.blockB=n;
            next.checkedA=false;next.checkedB=false;releasedBoth=false;
            answer='Block '+block+' · '+n+' bytes';
            note='The slot now holds the new pointer. Both slots use the same prepared heap.';
          }
        }else if(!size){
          stopped=true;
          note='Slot '+block+' has no live block. Allocate it before inspecting or freeing it.';
        }else if(step.op==='sizeA'||step.op==='sizeB'){
          if(first)next.checkedA=joint||prior.checkedA;else next.checkedB=joint||prior.checkedB;
          answer='Block '+block+' · '+size+' bytes requested';
          note='The size describes this live allocation. Heap bookkeeping and page usage are separate.';
        }else{
          if(first)next.blockA=0;else next.blockB=0;
          releasedBoth=prior.checkedA&&prior.checkedB&&!next.blockA&&!next.blockB;
          answer='TRUE · '+block+' released';
          note='This slot no longer names a live block. The other slot is unaffected.';
        }
        break;
      }
      case 'enterLock':case 'leaveLock':{
        if(step.op==='enterLock'){
          next.nesting++;
          next.deepest=Math.max(prior.deepest,next.nesting);
          answer='TRUE · depth '+next.nesting;
          note=prior.nesting?'The owner may enter again. Each entry requires its own leave.':'The calling thread now owns the section.';
        }else if(prior.nesting){
          next.nesting--;
          answer='void · depth '+next.nesting;
          note=next.nesting?'The outer entry still owns the section.':'The final matching leave releases ownership.';
        }else{
          stopped=true;
          note='The current thread has no outstanding entry. Remove this unmatched leave.';
        }
        break;
      }
      case 'commitPage':case 'uncommitPage':case 'readPage':{
        const committed=prior.pages[n];
        if(step.op==='readPage'){
          let length=1;
          while(n+length<prior.pages.length&&prior.pages[n+length]===committed)length++;
          next.fromPage=n;next.span=length;
          answer=(committed?'MEM_COMMIT':'MEM_RESERVE')+' · '+length*4096+' bytes';
          note='RegionSize covers '+length+' matching '+(length===1?'page':'pages')+' starting at page '+n+'.';
        }else{
          const make=step.op==='commitPage';
          next.pages=[...prior.pages];
          next.pages[n]=make;
          next.span=0;
          if(n===3&&committed&&!make)restoredPage=true;
          answer='Page '+n+(make?' · Committed':' · Reserved');
          note=make===committed?'The page already has the requested state. The call still succeeds.':make?
            'Committing the page keeps it within this reservation.':'The page returns to the reserved state without releasing its address range.';
        }
        break;
      }
      case 'getPosted':case 'translateKey':case 'sendPosted':{
        if(step.op==='getPosted'){
          if(prior.currentMessage!=='Empty'){
            stopped=true;
            note='Dispatch the current message before reusing the example’s single MSG slot.';
          }else{
            next.currentMessage=prior.posted;
            next.posted='Empty';
            answer=prior.posted==='Empty'?'FALSE · No message':'TRUE · '+prior.posted;
            note=prior.posted==='Empty'?'The queue is empty. This check returns without waiting.':'PM_REMOVE takes one message out of the queue.';
          }
        }else if(prior.currentMessage==='Empty'){
          stopped=true;
          note='Retrieve a message before using the MSG slot.';
        }else if(step.op==='translateKey'){
          if(prior.translated||prior.currentMessage!=='WM_KEYDOWN'){
            stopped=true;
            note='Only the original key-down is translated in this exercise, and only once.';
          }else{
            next.translated=true;
            next.posted='WM_CHAR';
            answer='Nonzero · WM_CHAR posted';
            note='This sample key produces a letter. The original key-down stays in the MSG slot.';
          }
        }else{
          next.handled=[...prior.handled,prior.currentMessage];
          if(prior.currentMessage==='WM_CHAR')next.typed='a';
          next.currentMessage='Empty';
          answer='0 · '+prior.currentMessage+' handled';
          note=next.typed?'The sample procedure appends the character.':'The sample handles the key-down without adding text.';
        }
        break;
      }
      case 'seek':
        next.offset=n;
        answer='TRUE · offset '+n;
        note='FILE_BEGIN selects the start as the origin. The next read begins at offset '+n+'.';
        break;
      case 'read':{
        next.bytes=cardText.slice(prior.offset,prior.offset+n);
        const copied=next.bytes.length;
        next.offset+=copied;
        if(copied<n)kind='partial';
        answer='TRUE · '+copied+' of '+n+' bytes'+(copied?' · '+next.bytes:'');
        note=!copied?'The synchronous read started at the end of the file. The byte count is zero.':
          'Advance by the '+copied+' returned '+(copied===1?'byte':'bytes')+' from '+prior.offset+' to '+next.offset+
          (copied<n?'. The request reached the end of this file.':'.');
        break;
      }
      case 'signalManual':case 'signalAuto':case 'resetManual':case 'resetAuto':{
        const manual=step.op==='signalManual'||step.op==='resetManual';
        const on=step.op==='signalManual'||step.op==='signalAuto';
        const same=on===(manual?prior.manual:prior.automatic);
        if(manual)next.manual=on;
        else next.automatic=on;
        answer='TRUE · '+(manual?'manual':'automatic')+' '+(on?'signaled':'cleared');
        note=same?'Repeating the operation leaves the event unchanged. Each event stores one signal.':
          on?'A signal is available for a later check. No other threads are waiting.':'The event becomes nonsignaled. The other event is independent.';
        break;
      }
      case 'checkManual':case 'checkAuto':{
        const manual=step.op==='checkManual';
        const available=manual?prior.manual:prior.automatic;
        if(!manual)next.automatic=false;
        if(!available)kind='timeout';
        answer=available?'WAIT_OBJECT_0':'WAIT_TIMEOUT';
        note=!available?'A zero-time check finds no signal and returns immediately.':
          manual?'The manual event stays signaled until an explicit reset.':'This successful check consumes the automatic signal.';
        break;
      }
      case 'take':
        if(next.permits){
          next.permits--;
          answer='WAIT_OBJECT_0 · one acquired';
          note='The count decreases from '+prior.permits+' to '+next.permits+'.';
        }else{
          kind='timeout';exhausted=true;answer='WAIT_TIMEOUT';
          note='There are no permits available. The zero-time wait returns immediately.';
        }
        break;
      case 'release':
        if(prior.permits+n>3){
          kind='refused';rejected=true;answer='FALSE · limit exceeded';
          note='Adding '+n+' to '+prior.permits+' would exceed the maximum of three. The count stays unchanged.';
        }else{
          next.permits+=n;
          answer='TRUE · previous count '+prior.permits;
          note='The previous count is captured before the increase. There are now '+next.permits+' available.';
        }
        break;
      case 'sta':case 'mta':{
        const requested=step.op==='sta'?'STA':'MTA';
        if(prior.mode!==requested&&prior.depth>0){
          if(prior.depth>=2)conflict=true;
          kind='refused';answer='RPC_E_CHANGED_MODE';
          note='The thread already uses '+prior.mode+'. This failed attempt adds no cleanup obligation.';
        }else{
          next.mode=requested;next.depth++;
          answer=prior.depth?'S_FALSE':'S_OK';
          note=prior.depth?'A repeated initialization in the same mode succeeds. Balance this call too.':
            'This thread enters the '+requested+' apartment model. One matching cleanup is required.';
        }
        break;
      }
      case 'leave':
        if(!prior.depth){
          kind='stopped';stopped=true;answer='Stopped before cleanup';
          note='There is no successful initialization left to balance. Remove this line or add the matching initialization first.';
        }else{
          next.depth--;
          if(!next.depth)next.mode='None';
          answer='void · '+next.depth+' outstanding';
          note=next.depth?'The apartment is still initialized on this thread.':'All successful initializations on this thread are now balanced.';
        }
        break;
      case 'move':case 'line':{
        next.pen={x:n,y:m};
        const line=step.op==='line';
        if(line)next.drawing=[...prior.drawing,{from:prior.pen,to:next.pen}];
        answer='TRUE · ('+n+', '+m+')';
        note=line?'Draw from ('+prior.pen.x+', '+prior.pen.y+') up to the endpoint. The next line will begin here.':
          'Only the current logical position changes. This move draws no segment.';
        break;
      }
      case 'position':
        answer='TRUE · ('+next.pen.x+', '+next.pen.y+')';
        note='Read back the logical position without moving it.';
        break;
      case 'count':
        answer='TRUE · '+(records.length-prior.queue)+' unread';
        note='Counting leaves every record in the queue.';
        break;
      case 'peek':case 'pop':{
        const read=step.op==='pop';
        next.batch=records.slice(prior.queue,prior.queue+n);
        if(read&&!next.batch.length){
          stopped=true;kind='stopped';next.batch=prior.batch;
          answer='Would wait for input';
          note='A synchronous read needs at least one record. The example ends here because no more input arrives.';
        }else{
          if(read)next.queue+=next.batch.length;
          if(next.batch.length<n)kind='partial';
          answer='TRUE · '+next.batch.length+' returned'+(next.batch.length?' · '+next.batch.join(', '):'');
          note=read?'Only the returned records leave the queue.':'Peeking leaves the input buffer unchanged, even when it is empty.';
        }
        break;
      }
    }
    if(stopped&&!answer){kind='stopped';answer='Stopped before '+call.name;}
    timeline.push({call,range,step,after:next,before:prior,answer,note,kind});
    prior=next;
    if(stopped)break;
  }
  const last=timeline.at(-1),a=timeline.at(-2),b=timeline.at(-3),c=timeline.at(-4);
  let won=flowGoal;
  switch(program.model){
    case 'walk':
      won=c?.step.op==='nodeParent'&&b?.step.op==='nodeChild'&&a?.step.op==='nodeNext'&&last?.step.op==='nodeNext'
        &&c.before.deviceAt===2&&prior.deviceAt===4;
      break;
    case 'ownership':won=reentered&&mutexTimeout&&!rejected&&!prior.locks[0]&&!prior.locks[1];break;
    case 'bounds':
      won=c?.step.op==='getLow'&&b?.step.op==='getHigh'&&a?.step.op==='arrayItem'&&a.step.args[0]===5
        &&last?.step.op==='arrayItem'&&last.step.args[0]===7;
      break;
    case 'strings':
      won=c?.step.op==='newText'&&c.after.units===3&&b?.step.op==='countText'&&a?.step.op==='scanText'&&last?.step.op==='freeText';
      break;
    case 'indicator':
      won=timeline.at(-5)?.step.op==='jobCount'&&c?.step.op==='pauseJob'&&c.after.parts===2&&b?.step.op==='resumeJob'
        &&a?.step.op==='jobCount'&&a.after.parts===4&&last?.step.op==='hideJob';
      break;
    case 'lines':
      won=timeline.at(-5)?.step.op==='textMetrics'&&timeline.at(-5)?.after.wrapMode===2&&c?.step.op==='setWrap'
        &&b?.step.op==='textMetrics'&&b.after.wrapMode===0&&a?.step.op==='setWrap'&&last?.step.op==='textMetrics'&&prior.wrapMode===1;
      break;
    case 'pipe':
      won=last?.step.op==='previewPipe'&&prior.fragment==='MAP'&&a?.step.op==='readPiece'&&a.after.fragment==='AS'
        &&b?.step.op==='readPiece'&&b.after.fragment==='ATL'&&c?.step.op==='previewPipe'&&c.after.fragment==='ATL';
      break;
    case 'slots':
      won=last?.step.op==='slotFree'&&a?.step.op==='slotRead'&&a.after.slot===2&&b?.step.op==='slotSet'
        &&c?.step.op==='slotError'&&!c.after.slot&&timeline.at(-5)?.step.op==='slotRead';
      break;
    case 'batches':
      won=prior.row===3&&!prior.held.join('')&&timeline.length===5&&timeline[0]?.step.op==='batchNext'
        &&timeline[0].step.args[0]===2&&a?.step.op==='batchNext'&&a.step.args[0]===2&&last?.step.op==='releaseRow';
      break;
    case 'references':
      won=last?.step.op==='dropView'&&a?.step.op==='dropView'&&b?.step.op==='dropOriginal'
        &&c?.step.op==='keepView'&&timeline.at(-5)?.step.op==='getView'&&!prior.views;
      break;
    case 'paint':
      won=last?.step.op==='closePaint'&&a?.step.op==='readBounds'&&b?.step.op==='openPaint'
        &&c?.step.op==='readBounds'&&c.after.pending===3;
      break;
    case 'rate':
      won=last?.step.op==='showRate'&&prior.rate===3&&a?.step.op==='takeSample'&&b?.step.op==='showRate'&&b.after.rate===12;
      break;
    case 'capture':won=last?.step.op==='packetCount'&&prior.packet===1&&a?.step.op==='releasePacket'&&a.step.args[0]===4
      &&b?.step.op==='acquirePacket'&&c?.step.op==='releasePacket'&&c.step.args[0]===0&&timeline.at(-5)?.step.op==='acquirePacket';break;
    case 'printing':won=prior.job==='Submitted'&&prior.printed.join(',')==='Atlas,Notes';break;
    case 'heap':won=releasedBoth;break;
    case 'critical':won=prior.deepest===3&&!prior.nesting;break;
    case 'pages':won=restoredPage&&!prior.pages[0]&&prior.pages[1]===true&&prior.fromPage===1&&prior.span===2;break;
    case 'messages':won=prior.typed==='a'&&prior.handled.join(',')==='WM_KEYDOWN,WM_CHAR';break;
    case 'cursor':won=last?.step.op==='read'&&!last.after.bytes&&a?.step.op==='read'&&a.after.bytes==='ICA';break;
    case 'events':won=c?.step.op==='checkManual'&&c.kind==='success'&&b?.step.op==='checkManual'&&b.kind==='success'
      &&a?.step.op==='checkAuto'&&a.kind==='success'&&last?.step.op==='checkAuto'&&last.kind==='timeout';break;
    case 'semaphore':won=exhausted&&!rejected&&prior.permits===3;break;
    case 'apartment':won=conflict&&!prior.depth;break;
    case 'pen':won=last?.step.op==='position'&&closed(prior.drawing)&&prior.pen.x===prior.drawing[0]?.from.x&&prior.pen.y===prior.drawing[0]?.from.y;break;
    case 'records':won=last?.step.op==='count'&&prior.queue===2&&a?.step.op==='pop'&&a.after.batch.length===2&&b?.step.op==='peek'&&b.after.batch.length===2;break;
  }
  return {ok:true,ir,ranges,timeline,won:won&&!stopped,stopped,key:JSON.stringify({adapterVersion:2,ruleVersion:5,digest,ir})};
}
