import type {Instruction} from '../content/catalog-schema.ts';
import type {ProgramFrame} from './program.ts';

// Fixed, fictional examples. No program path, callback, pointer, PID, handle
// or native instruction comes from the editor. Only waits advance this clock.
const children=[
  {name:'Preview',duration:4,code:0,result:'preview ready'},
  {name:'Document',duration:8,code:5,result:'input declined'},
] as const;
const workers=[
  {name:'Thumbnail',duration:2,code:4,result:'four tiles'},
  {name:'Renderer',duration:6,code:12,result:'twelve tiles'},
] as const;
export type Activity='childRun'|'workerRun';
export type JobState={
  id:Activity;slot:number;elapsed:number;handle:boolean;primary:boolean;
  timedOut:boolean;checkedThread:boolean;checkedOwner:boolean;observed:number;
};
export function beginJob(id:Activity):JobState{
  return {id,slot:-1,elapsed:0,handle:false,primary:false,timedOut:false,
    checkedThread:false,checkedOwner:false,observed:-1};
}
export function jobDetails(s:JobState){
  const spec=(s.id==='childRun'?children:workers)[s.slot];
  const done=!!spec&&s.elapsed===spec.duration;
  const phase=!spec?'Ready':done?'Signaled':'Running';
  const checked=s.id==='childRun'?s.timedOut:s.checkedThread&&s.checkedOwner;
  return {spec,phase,done,achieved:done&&s.slot===1&&checked&&s.observed===spec?.code};
}
export function jobLabel(s:JobState){
  const {spec,phase}=jobDetails(s);
  if(!spec)return 'Ready';
  const handles=(s.handle?1:0)+(s.primary?1:0);
  return phase+' · '+s.elapsed+' ms · '+handles+(handles===1?' open handle':' open handles');
}

type Kind=ProgramFrame['kind'];
function jobStep(state:JobState,answer:string,note:string,kind:Kind='success'){
  return {state,answer,note,kind,won:kind==='success'&&!state.handle&&!state.primary&&jobDetails(state).achieved};
}
function stopJob(s:JobState,note:string){
  return jobStep(s,'Sequence stopped',note,'stopped');
}

export function advanceJob(s:JobState,{op,args}:Instruction){
  const child=s.id==='childRun';
  const {spec,done}=jobDetails(s);
  const subject=child?'process':'thread';
  if(op===(child?'startChild':'startWorker')){
    if(spec)return stopJob(s,'This lab has one creation per run. A new call could overwrite the handle you need for cleanup.');
    const slot=args[0];
    if(slot!==0&&slot!==1)return stopJob(s,'Select one of the two prepared jobs.');
    const next={...s,slot,handle:true,primary:child};
    return child?
      jobStep(next,'TRUE · PID 5020 · TID 7160','PROCESS_INFORMATION gives you a process handle and a separate primary thread handle. Successful creation alone cannot confirm the helper has finished initializing.'):
      jobStep(next,'Thread handle · TID 6104','The worker shares the viewer’s address space. The prepared job data stays valid until it returns. This thread could have started before the creator received the handle.');
  }
  if(!spec)return stopJob(s,'Start the '+subject+' first. No handle is available yet.');
  if(op==='closePrimary'&&child){
    if(!s.primary)return stopJob(s,'The primary thread handle was already closed. Close each obtained handle exactly once.');
    return jobStep({...s,primary:false},'TRUE · primary thread handle closed',
      'This releases the caller’s thread reference. '+(s.handle?'You still have a separate process handle for waits and queries.':'Both returned handles are now closed.'));
  }
  if(!s.handle)return stopJob(s,'The '+subject+' handle is closed. Keep it until the last wait and query are complete.');
  if(!child&&(op==='idWorker'||op==='ownerWorker')){
    if(done)return stopJob(s,'In this lesson, check identity while the worker is live. Move the identity query before its final wait.');
    return op==='idWorker'?
      jobStep({...s,checkedThread:true},'6104 · worker TID','The handle leads to the same thread ID written by CreateThread. The interface runs on a different thread, 6100.'):
      jobStep({...s,checkedOwner:true},'4200 · viewer PID','This is the process that owns both threads. The worker and the interface have different thread IDs and share PID 4200.');
  }
  if(op===(child?'waitChild':'waitWorker')){
    const ms=args[0]??0;
    const elapsed=s.elapsed+ms<spec.duration?s.elapsed+ms:spec.duration;
    const advance=elapsed-s.elapsed;
    if(elapsed<spec.duration){
      return jobStep({...s,elapsed,timedOut:true},'WAIT_TIMEOUT · '+advance+' ms',
        (ms===0?'A poll returns immediately.':'The interval expired.')+' The '+subject+' is still running. A timeout leaves the work and the handle intact.','timeout');
    }
    return jobStep({...s,elapsed},'WAIT_OBJECT_0 · '+advance+' ms',
      done?'The object stays signaled. This wait returns immediately, even with time left in its interval.':
      'The '+subject+' ended. Its object signaled after '+advance+' ms of this wait. The handle remains usable for a final status query.');
  }
  if(op===(child?'statusChild':'statusWorker')){
    if(!done)return jobStep({...s,observed:259},'TRUE · 259 · STILL_ACTIVE',
      'The query succeeded while the '+subject+' was running. Wait for the object to signal before interpreting a result. Reserve 259 for STILL_ACTIVE.','partial');
    return jobStep({...s,observed:spec.code},'TRUE · '+spec.code+' · '+spec.result,
      child?'TRUE reports that you read the code. The helper defines the meaning of '+spec.code+'. This value is separate from the caller’s last error.':
        'The thread procedure returned the tile count. You can read it through the handle after the worker has finished.');
  }
  if(op===(child?'closeChild':'closeWorker')){
    const result=done?s.observed===spec.code?'The caller keeps its copy of the result.':'The caller missed the final code. Read it before closing.':
      'The '+subject+' keeps running in this sample. Closing the last local handle leaves the caller without a way to wait here.';
    return jobStep({...s,handle:false},'TRUE · '+subject+' handle closed',
      result+(s.primary?' The primary thread handle still needs closing.':''));
  }
  return stopJob(s,'Choose a call on the selected handle.');
}
