// One reader, one optional request from a second thread. This deterministic
// illustration uses a single event. It neither reads a device nor runs code.
export type Race={
  offset:number;length:number;wait:number;service:number;cancel:number;delay:number;
};
export const races={
  Timeout:{offset:24,length:8,wait:8,service:18,cancel:0,delay:4},
  Poll:{offset:24,length:8,wait:0,service:18,cancel:0,delay:4},
  'Cancel wins':{offset:24,length:8,wait:8,service:18,cancel:10,delay:4},
  'Read wins':{offset:24,length:8,wait:8,service:18,cancel:10,delay:12},
  'Too late':{offset:24,length:8,wait:8,service:18,cancel:22,delay:4},
  'Short read':{offset:24,length:12,wait:30,service:18,cancel:0,delay:4},
} satisfies Record<string,Race>;
export type RaceName=keyof typeof races;
export type ReadStep='prepare'|'issue'|'wait'|'early'|'cancel'|'finish'|'collect'|'release';
export type ReadResult='ready'|'pending'|'read'|'aborted'|'eof';
export type RaceEvent={
  step:ReadStep;ms:number;title:string;body:string;answer:string;call:string;
  state:ReadResult;cancel:'none'|'missed'|'accepted';bytes:number|null;known:boolean;
  owned:boolean;waited:number;event:'clear'|'set'|'unused'|'closed';
  topic:string;component:string;source:string;
};
export type RaceLog={
  steps:RaceEvent[];finish:number;expired:boolean;accepted:boolean;aborted:boolean;bytes:number|null;
};
export function validRace(value:Race){
  const int=(x:number,min:number,max:number)=>Number.isInteger(x)&&x>=min&&x<=max;
  return int(value.offset,0,32)&&int(value.length,1,32)&&int(value.wait,0,60)
    &&int(value.service,1,30)&&int(value.cancel,0,30)&&int(value.delay,1,30);
}
const read='overlapped-read';
const timeout='overlapped-timeout';
const stop='overlapped-cancel';
const result='overlapped-poll';
export function raceLog(race:Race):RaceLog{
  if(!validRace(race))throw RangeError('Check the timing and byte ranges.');
  const {offset,length,wait,service,cancel,delay}=race;
  const eof=offset===32;
  const accepted=!eof&&cancel>0&&cancel<service;
  const aborted=accepted&&cancel+delay<service;
  const finish=eof?0:aborted?cancel+delay:service;
  const expired=wait<finish;
  const bytes=eof||aborted?null:Math.min(length,32-offset);
  const steps:RaceEvent[]=[];
  const log=(step:ReadStep,ms:number,title:string,call:string,answer:string,body:string,topic:string,component:string,source:string)=>{
    const prior=steps.at(-1);
    const first=step==='prepare';
    const end=step==='release';
    const state:ReadResult=first?'ready':eof?'eof':step==='finish'?(aborted?'aborted':'read'):
      step==='issue'?'pending':prior?.state??'ready';
    const known=!first&&(eof||step==='collect'||!!prior?.known);
    const completed=state==='read'||state==='aborted';
    steps.push({step,ms,title,body,answer,call,topic,component,source,state,
      cancel:step==='cancel'?(accepted?'accepted':'missed'):prior?.cancel??'none',
      bytes:known?bytes:null,known,owned:!end,waited:Math.min(wait,ms),
      event:end?'closed':state==='eof'?'unused':completed?'set':'clear'});
  };
  log('prepare',0,'Set up one request','OVERLAPPED','Offset '+offset+' · '+length+' B requested',
    'The viewer has an overlapped file handle. It reserves a buffer and one operation record with a manual-reset event. The file contains 32 bytes.',read,'overlapped','aoover');
  if(eof){
    log('issue',0,'The request starts at the end','ReadFile','FALSE · ERROR_HANDLE_EOF',
      'The last byte is at 31. For this schedule the viewer learns of the end immediately. No pending read remains, so it skips the wait and any cancellation.',read,'ao-end','read');
  }else{
    log('issue',0,'The read is in progress','ReadFile','FALSE · ERROR_IO_PENDING',
      'The call returns before any result is ready. The viewer checks the last error immediately and leaves the buffer and record in place.',read,'ao-pending','read');
    log('wait',0,wait?'Start a bounded wait':'Check once','GetOverlappedResultEx',
      wait?'Up to '+wait+' ms':'0 ms · poll',
      wait?'The reader can wait for up to '+wait+' ms. A second thread can request cancellation while the reader waits.':
        'The reader asks for the result without waiting. A pending request still owns its output buffer.',timeout,'ao-timed','aotimed');
    const pending:{ms:number;order:number;emit():void}[]=[];
    if(expired)pending.push({ms:wait,order:3,emit:()=>log('early',wait,wait?'Only the wait expired':'Still pending',
      'GetOverlappedResultEx',wait?'FALSE · WAIT_TIMEOUT':'FALSE · ERROR_IO_INCOMPLETE',
      'The request is still active. The byte count is unavailable. The reader now calls GetOverlappedResult with waiting enabled and keeps the same record.',
      timeout,wait?'ao-expired':'ao-partial','aotimed')});
    if(cancel>0)pending.push({ms:cancel,order:2,emit:()=>log('cancel',cancel,accepted?'Cancellation requested':'No pending match',
      'CancelIoEx',accepted?'TRUE · request accepted':'FALSE · ERROR_NOT_FOUND',
      accepted?'The second thread names this particular read. It may still finish normally. The viewer cannot reuse the buffer yet.':
        'The read finished before this call. The viewer kept its record until the second thread returned. This call leaves the original result intact.',
      stop,'ao-match','aocancel')});
    pending.push({ms:finish,order:0,emit:()=>log('finish',finish,aborted?'Cancellation takes effect':'The read finishes',
      'Manual-reset event','Signaled',aborted?
        'The cancellation took effect before the scheduled read. The reader must retrieve the final status to learn what happened.':
        (accepted?'The read finishes before cancellation can take effect. ':'')+'The event now signals completion. The reader still needs to check the result before using any bytes.',
      read,'ao-event','aoover')});
    pending.push({ms:finish,order:1,emit:()=>log('collect',finish,aborted?'No data to consume':bytes===length?'Full range received':'A shorter successful read',
      expired?'GetOverlappedResult':'GetOverlappedResultEx',aborted?'FALSE · ERROR_OPERATION_ABORTED':'TRUE · '+bytes+' B transferred',
      (expired?'The follow-up call waited another '+(finish-wait)+' ms. ':'The first wait returned after '+finish+' ms. ')+
        (bytes===null?'The reader discards the output and ignores the count from the failed call.':
        'The reader can use '+bytes+' of '+length+' requested bytes, starting at '+offset+'. '+
          (bytes===length?'The entire request fits.':'It reached the end at offset 32.')),
      result,aborted?'ao-abort':'ao-count',expired?'aoquery':'aotimed')});
    pending.sort((a,b)=>a.ms-b.ms||a.order-b.order);
    for(const action of pending)action.emit();
  }
  log('release',eof?0:Math.max(cancel,finish),'Retire this request','Viewer cleanup','Buffer available',
    'Both threads are done with the request. The viewer closes its event and can release or reuse the buffer and record. This ends the simulation.',stop,'ao-free','aolife');
  return {steps,finish,expired,accepted,aborted,bytes};
}
