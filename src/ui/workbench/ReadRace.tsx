import {ActivityLink} from './ActivityLink';
import {useMemo,useRef,useState,type CSSProperties} from 'react';
import {raceLog,races,type Race,type RaceEvent,type RaceName,type RaceLog,type ReadStep} from '../../domain/simulation/read-race.ts';
import {Example,Inspect,Reference,Settings,usePlayback,type Setting,type ExampleChoice,type ExperimentProps} from './ExperimentControls';
import {Icon} from './Icon';
import '../styles/read-race.css';

const titles:Record<ReadStep,string>={prepare:'Setup',issue:'Read',wait:'Wait',early:'Return',cancel:'Cancel',finish:'Signal',collect:'Result',release:'Retire'};
const scheduleNames=Object.keys(races) as RaceName[];
const events={clear:'○ Clear',set:'✓ Set',closed:'Closed',unused:'Unused'};
const states={ready:'Ready',pending:'Pending',read:'Success',aborted:'Aborted',eof:'At end'};
function start(input:ExperimentProps['input']):{name:string;race:Race;mark:ReadStep}{
  const value=Number(input?.value);
  const sample={...races.Timeout};
  switch(input?.topic){
    case 'overlapped-read':return {name:'From ReadFile',race:{...sample,length:value,offset:Number(input.factor??24)},mark:'issue'};
    case 'overlapped-timeout':return {name:'From GetOverlappedResultEx',race:{...sample,wait:value},mark:value<sample.service?'early':'collect'};
    case 'overlapped-cancel':return {name:'From CancelIoEx',race:value===2?races['Too late']:value===1?races['Read wins']:races['Cancel wins'],mark:'cancel'};
    case 'overlapped-poll':return {name:'From GetOverlappedResult',race:value===2?races['Cancel wins']:races.Poll,mark:value===0?'early':'collect'};
    default:return {name:'Timeout',race:sample,mark:'early'};
  }
}
function anchor(race:Race,mark:ReadStep){
  const index=raceLog(race).steps.findIndex(x=>x.step===mark);
  return index>=0?index:1;
}
function choices(race:Race,log:RaceLog,point:RaceEvent):ExampleChoice[]{
  const {offset,length,wait}=race;
  return [
    {topic:'overlapped-read',label:length+' B at '+offset,values:{argument:String(length),factor:String(offset)},
      reason:'Try your byte range with the same 32-byte file. This separate example always lets the read finish without cancellation.'},
    {topic:'overlapped-timeout',label:wait+' ms',values:{argument:String(wait)},
      reason:'Reuse your first wait. The code example has an independent 8-byte read that finishes at 18 ms without cancellation.'},
    {topic:'overlapped-cancel',label:!race.cancel?'Canceled':!log.accepted?'Already done':log.aborted?'Canceled':'Read wins',
      reason:'Compare a cancellation schedule for a separate 8-byte read. Choose another preset in the editor to change the outcome.'},
    {topic:'overlapped-poll',label:point.state==='aborted'?'C':point.state==='read'?'B':'A',
      reason:'This sample polls one of three independent records. A is pending, B has returned 8 bytes and C has finished by cancellation.'},
  ];
}
function FileRange({race,point}:{race:Race;point:RaceEvent}){
  const edge=race.offset+race.length;
  const capacity=32-race.offset;
  const file=Array.from({length:32},(_,i)=>i);
  return <section className="rr-file" aria-label="Source file">
    <div><strong>File · 32 B</strong><span>{race.length} B from offset {race.offset} · {capacity} B left</span></div>
    <div className="rr-bytes" aria-hidden="true" data-end={capacity===0}>
      {file.map(n=><i key={n} data-want={n>=race.offset&&n<edge}
        data-read={point.bytes!==null&&n>=race.offset&&n<race.offset+point.bytes}/>)}
    </div>
    <div><small>0</small>
      <small>{capacity===0?'At end of file':point.bytes!==null?point.bytes+' B received':
        edge>32?(edge-32)+' B beyond end':'Range fits'}</small>
      <small>31</small></div>
  </section>;
}
function Timing({race,point,log}:{race:Race;point:RaceEvent;log:RaceLog}){
  const now=point.ms;
  const limit=Math.max(race.service,race.wait,race.cancel+(race.cancel?race.delay:0),1);
  const percent=(t:number)=>100*t/limit+'%';
  function row(title:string,start:number,target:number,actual:number,id:string,label:string,active=true){
    const seen=Math.max(0,Math.min(now,actual)-start);
    return <div className="rr-track" data-row={id} data-active={active} key={id}>
      <b>{title}</b>
      <span aria-hidden="true" style={{'--progress':percent(now)} as CSSProperties}>
        <i className="rr-span" style={{left:percent(start),width:percent(target-start)}}/>
        <i className="rr-solid" style={{left:percent(start),width:percent(seen)}}/>
        <i className="rr-cursor"/>
      </span>
      <small>{label}</small>
    </div>;
  }
  const latest=race.cancel+race.delay;
  const cancelStart=point.cancel!=='none';
  const stopped=point.state==='aborted'||point.state==='read';
  const eof=race.offset===32;
  const maxWait=Math.min(log.finish,race.wait);
  return <div className="rr-clock">
    <div><b>{now} ms</b><small>Fill shows elapsed activity · outlines show plans</small></div>
    {row('Read',0,race.service,log.finish,'read',eof?'At end':stopped?log.finish+' ms':race.service+' ms',!eof)}
    {row('First wait',0,race.wait,maxWait,'wait',eof?'Skipped':!race.wait?'Poll':point.waited+' / '+race.wait,!eof)}
    {row('Cancel',race.cancel,latest,Math.min(log.finish,latest),'cancel',
      !race.cancel?'Off':eof?'Skipped':point.cancel==='missed'?'Too late':cancelStart&&stopped?(log.aborted?'Won':'Lost'):
        race.cancel+' → '+latest,!eof&&!!race.cancel)}
    <div className="rr-scale" aria-hidden="true"><small>0 ms</small><small>{limit} ms</small></div>
  </div>;
}
function Readout({point}:{point:RaceEvent}){
  return <div className="rr-counters">
    <span><small>Operation</small><b>{states[point.state]}</b></span>
    <span><small>Event</small><b>{events[point.event]}</b></span>
    <span><small>Read count</small><b>{point.bytes===null?point.known?'None':'Unknown':point.bytes+' B'}</b></span>
    <span><small>Storage</small><b>{point.owned?'Held':'Reusable'}</b></span>
  </div>;
}
export default function ReadRace({input,close}:ExperimentProps){
  const seed=useMemo(()=>start(input),[input]);
  const [race,change]=useState(seed.race);
  const [name,label]=useState(seed.name);
  const log=useMemo(()=>raceLog(race),[race]);
  const initial=useMemo(()=>anchor(seed.race,seed.mark),[seed]);
  const {at,controls,manual,seek,pause}=usePlayback(log.steps.length,initial);
  const point=log.steps[at];
  const stage=useRef<HTMLDivElement>(null);
  const tune=useRef<HTMLDivElement>(null);
  if(!point)return null;
  function apply(next:Race,title:string,mark:ReadStep){
    change(next);label(title);seek(anchor(next,mark),raceLog(next).steps.length-1);
  }
  function property(key:keyof Race,title:string,minimum:number,maximum:number):Setting{
    const items=Array.from({length:maximum-minimum+1},(_,i)=>{
      const n=minimum+i;return [n,key==='cancel'&&n===0?'Off':key==='wait'&&n===0?'Poll':String(n)] as const;
    });
    const noWait=race.offset===32;
    return {label:title,items,value:race[key],disabled:(key==='delay'&&!race.cancel)||(noWait&&key!=='offset'&&key!=='length'),
      set:n=>{
        const next={...race,[key]:n};
        const during=key==='wait'?(n<raceLog(next).finish?'early':'collect'):key==='length'||key==='offset'?'issue':
          next.cancel?'cancel':'wait';
        apply(next,'My schedule',during);
      }};
  }
  function focus(ref:HTMLDivElement|null){
    pause();ref?.focus({preventScroll:true});ref?.scrollIntoView({block:'start'});
  }
  return <div className="rr-lab" data-manual={!!manual}>
      <ActivityLink to={{type:'experiment',id:'io'}} pause={pause}/>
    <div className="exp-controls rr-presets">
      {scheduleNames.map(k=><button type="button" key={k} aria-pressed={k===name} onClick={()=>
        apply(races[k],k,races[k].cancel?'cancel':k==='Short read'?'collect':'early')}>{k}</button>)}
      <button type="button" onClick={()=>apply(seed.race,seed.name,seed.mark)}><Icon name="reset" size={14}/>Reset</button>
    </div>
    <div className="rr-grid">
      <div className="rr-stage" tabIndex={-1} ref={stage}>
        <div className="rr-title"><b>{name} · {at+1} / {log.steps.length}</b>{controls}</div>
        <div className="rr-ticks">
          {log.steps.map((item,i)=><button type="button" key={item.step}
            aria-label={titles[item.step]+' at '+item.ms+' ms'} aria-current={at===i?'step':undefined}
            data-seen={at>i} onClick={()=>seek(i)}>
            {titles[item.step]}<small>{item.ms} ms</small>
          </button>)}
        </div>
        <Timing race={race} point={point} log={log}/>
        <Readout point={point}/>
        <div className="rr-report" role="status" aria-atomic="true" data-warning={point.state==='eof'||point.state==='aborted'||point.step==='early'||point.cancel==='missed'}>
          <h4>{point.title} · {point.ms} ms</h4>
          <div><b>{point.call}</b> <code>{point.answer}</code></div>
          <p>{point.body}</p>
        </div>
        <div className="exp-links">
          <button type="button" className="exp-jump" onClick={()=>focus(tune.current)}>Change timing<Icon name="down" size={15}/></button>
          <Inspect topic={point.topic} id={point.component} close={close}/><Reference id={point.source}/>
        </div>
      </div>
      <div className="rr-tune" tabIndex={-1} ref={tune}>
        <h4>Change the schedule</h4>
        <Settings values={[property('service','Read time (ms)',1,30),property('wait','First wait (ms)',0,60),
          property('cancel','Cancel at (ms)',0,30),property('delay','Cancel delay (ms)',1,30)]}/>
        <small>Cancel delay starts when the second thread requests cancellation. The read wins a tie.</small>
        <FileRange race={race} point={point}/>
        <Settings values={[property('offset','File offset',0,32),property('length','Bytes requested',1,32)]}/>
        <button type="button" className="exp-jump" onClick={()=>focus(stage.current)}>Back to timeline<Icon name="up" size={15}/></button>
        <small>{race.offset===32?'The request starts at EOF. Choose a smaller offset to try a wait.':
          'Each change recalculates the sequence. Choose Result to check the final read.'}</small>
      </div>
    </div>
    <details className="exp-notes" onToggle={e=>{if(e.currentTarget.open)pause();}}>
      <summary>Setup, timing rules and evidence</summary>
      <p>The viewer holds an ordinary file open with FILE_FLAG_OVERLAPPED. The event is unique to this read. One thread issues ReadFile and checks the status. GetOverlappedResultEx uses a nonalertable wait. After a timeout or an incomplete poll, GetOverlappedResult waits for the final status. The viewer checks the last error immediately after any false return.</p>
      <p>Time starts when the viewer issues the read. A second thread can request cancellation with CancelIoEx. The model lets the read finish first on equal deadlines. A cancellation that matches takes effect only if its delay ends before the scheduled read. For events at the same instant, the model collects a finished read before any cancellation attempt, and places that attempt before an unfulfilled wait returns. In a late attempt the reader has already collected its result. The viewer keeps its storage until the original result is known and both threads are done.</p>
      <p>Each step shows an event. Play spaces steps for reading. A real pending read can finish at other times, return immediately, or fail for other reasons. These times and tie rules belong to the example. Completion ports are a separate topic.</p>
      <div className="exp-links">
        {['read','aoover','aosync','aoquery','aotimed','aocancel','aolife','last'].map(id=><Reference id={id} key={id}/>)}
        <Inspect topic="completion-ports" id="iocp" close={close}/>
      </div>
    </details>
    <Example choices={choices(race,log,point)} pause={pause} close={close}/>
  </div>;
}
