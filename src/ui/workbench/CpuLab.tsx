import {ActivityLink} from './ActivityLink';
import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import {dispatchTimeline,firstDifference,maxWake,names,presets,totals,type Parameters,type Thread,type Tick}
  from '../../domain/simulation/cpu.ts';
import {Example,Inspect,Reference,Settings,usePlayback,type ExperimentProps,type ExampleChoice,type Setting} from './ExperimentControls';
import {Icon} from './Icon';
import '../styles/cpu-lab.css';

const labels={A:'Renderer',B:'Worker',C:'Input'};
const priorities=[[7,'7 · Below'],[8,'8 · Normal'],[9,'9 · Above']] as const;
const options=(n:number,offset=0)=>Array.from({length:n},(_,i)=>[i+offset,String(i+offset)] as const);
const delay=options(maxWake+1);
const equal=(a:Parameters,b:Parameters)=>a.cpu===b.cpu&&a.worker===b.worker&&a.peer===b.peer&&a.input===b.input&&
  a.wake===b.wake&&a.burst===b.burst&&a.slice===b.slice;
type Setup={p:Parameters;message:string};
function defaults(input:ExperimentProps['input']):Setup{
  const p:Parameters={...presets.Wake};
  const fallback={p,message:'A and B have work. C is waiting for input. Which thread will run when C wakes up?'};
  if(!input)return fallback;
  if(input.topic==='threads'){
    const level=Number(input.value)+7;
    if(level===7||level===8||level===9)return {p:{...p,worker:level},
      message:'Your GetThreadPriority example uses worker '+input.value+'. A starts at the corresponding base priority of '+level+'.'};
  }
  if(input.topic==='priority-boost'){
    const slot=+input.value;
    return {p:{...p,burst:slot?0:2,input:slot===2?16:8},message:'Your GetThreadPriorityBoost example selected '+
      (slot===0?'input. C gets the illustrated boost.':slot===1?'the batch thread. C gets no boost.':'base 16. C is outside the normal boost range.')};
  }
  if(input.topic==='process-cpu'||input.topic==='thread-cpu'){
    const parallel=input.topic==='process-cpu'&&input.value==='1';
    return {p:{...p,cpu:parallel?2:1},message:'Compare execution time with elapsed time. This separate workload uses ticks instead of the API example’s milliseconds.'};
  }
  return fallback;
}
function effects(p:Parameters):ExampleChoice[]{
  const label=priorities.find(([level])=>level===p.worker)?.[1].split(' · ')[1]??'Normal';
  return [
    {topic:'threads',label,reason:'A has base priority '+p.worker+' in the normal priority class. The matching worker query returns its relative setting. It cannot tell you who runs next.'},
    {topic:'priority-boost',label:p.input===16?'Base 16':p.burst?'Input':'Batch',
      reason:'Compare C with this separate policy example. The flag says whether boosting is disabled. It does not report a boost amount or a live priority.'},
    {topic:'process-cpu',label:p.cpu===2?'Parallel':'One thread',
      reason:'This separate example measures the sum of thread execution times across a process. Its milliseconds come from the example fixture.'},
    {topic:'thread-cpu',label:'Completed',reason:'A separate example shows the user and kernel time of one completed worker. Its wait time does not count as execution.'},
  ];
}
function assignment(step:Tick|undefined){
  return step?.running.map((name,i)=>'CPU '+i+' · '+(name??'Idle')).join(' / ')??'Finished';
}
function settingsText(p:Parameters){
  return p.cpu+(p.cpu===1?' processor':' processors')+' · base '+[p.worker,p.peer,p.input].join('/')+' · wake '+p.wake+
    ' · slice '+p.slice+' · '+(p.burst&&p.input<16?'+2 boost':'no boost');
}

function Schedule({rows,at,choose,pinned,active}:{rows:Tick[];at:number;choose(n:number):void;pinned?:Tick[]|undefined;active:Thread}){
  const rail=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const el=rail.current;
    const selected=el?.querySelectorAll('button')[at];
    const span=Math.max(rows.length,pinned?.length??0);
    if(!el||!selected||!span)return;
    function reveal(){
      if(!el||!selected)return;
      const bounds=el.getBoundingClientRect(),box=selected.getBoundingClientRect();
      if(box.left<bounds.left+3)el.scrollLeft-=bounds.left+3-box.left;
      if(box.right>bounds.right-3)el.scrollLeft+=box.right-bounds.right+3;
    }
    reveal();
    const resize=new ResizeObserver(reveal);
    resize.observe(el);
    return ()=>resize.disconnect();
  },[at,rows,pinned]);
  function select(n:number,focus=false){
    const b=rail.current?.querySelectorAll('button')[n];
    if(!b)return;
    choose(n);
    if(focus)b.focus({preventScroll:true});
  }
  const count=Math.max(rows.length,pinned?.length??0);
  const yCurrent=rows[0]?.running.length??1;
  const yPinned=pinned?.[0]?.running.length??0;
  function labelsFor(n:number,pin=false){
    return [0,1].slice(0,n).map(i=><b key={(pin?'p':'a')+i}>{pin?'Pin ':'CPU '}{i}</b>);
  }
  function blocks(row:Tick|undefined,n:number,pin=false){
    return [0,1].slice(0,n).map(i=>{
      const id=row?.running[i];
      return <span key={(pin?'p':'a')+i} data-pinned={pin} data-who={id??'idle'} data-tracked={active===id}>
        {id??(row?'·':'–')}</span>;
    });
  }
  return <div className="cpu-timeline">
    <div className="cpu-axis" aria-hidden="true"><small>Tick</small>{labelsFor(yCurrent)}{labelsFor(yPinned,true)}</div>
    <div className="cpu-track" ref={rail}>
      {Array.from({length:count},(_,i)=>{
        const row=rows[i];
        const label='Tick '+i+' · '+assignment(row)+(pinned?' · Pinned '+assignment(pinned[i]):'');
        return <button key={label} type="button" disabled={!row} aria-label={label} title={label}
          onKeyDown={e=>{
            const offsets={ArrowLeft:i-1,ArrowRight:i+1,Home:0,End:rows.length-1};
            if(!Object.hasOwn(offsets,e.key))return;
            e.preventDefault();select(offsets[e.key as keyof typeof offsets],true);
          }} aria-current={i===at?'step':undefined} tabIndex={i===at?0:-1} onClick={()=>select(i)}
          data-diff={!!pinned&&assignment(row)!==assignment(pinned[i])} data-past={i<at}>
          <small>{i}</small>{blocks(row,yCurrent)}{blocks(pinned?.[i],yPinned,true)}
        </button>;
      })}
    </div>
  </div>;
}

function inspectTick(frame:Tick,id:Thread){
  const t=frame.threads[id];
  if(t.role==='waiting')return 'Blocked on input. Priority does not make the wait complete.';
  if(t.role==='finished')return 'This thread has finished and leaves the competition for time.';
  if(t.role==='ready'){
    const k=frame.ready.filter(other=>frame.threads[other].priority===t.priority).indexOf(id)+1;
    return 'Ready at position '+k+' in the ready queue at priority '+t.priority+'. It has no CPU in this interval.';
  }
  return 'Running on CPU '+t.cpu+' with '+t.left+(t.left===1?' tick':' ticks')+' left in this slice, including this tick.';
}

function Processes({frame,active,watch}:{frame:Tick;active:Thread;watch(id:Thread):void}){
  return <div className="cpu-processes">
    {names.map(id=>{
      const w=frame.threads[id];
      return <button type="button" data-who={id} key={id} aria-pressed={id===active} onClick={()=>watch(id)}>
        <b>{id} · {labels[id]}</b>
        <strong>{w.role==='running'?'CPU '+w.cpu:w.role==='ready'?'Ready':w.role==='waiting'?'Waiting':'Done'}</strong>
        <small>Base {w.base} · Now {w.priority}</small>
        <span className="cpu-work" aria-hidden="true">
          {Array.from({length:w.used+w.remaining},(_,i)=><i key={id+String(i)} data-work={i<w.used?'used':w.role==='running'&&i===w.used?'now':'left'}/>)}
        </span>
        <small>{w.used} used · {w.remaining} left</small>
      </button>;
    })}
  </div>;
}

function Summary({rows,compare}:{rows:Tick[];compare?:Tick[]|undefined}){
  const work=totals(rows);
  const pinned=compare&&totals(compare);
  return <div className="cpu-summary">
    <h4>Whole run · ticks</h4>
    <table>
      <caption className="sr">Thread times, including ready delay and blocked time</caption>
      <thead><tr><th>Thread</th><th>First</th><th>End</th><th>Ran</th><th>Ready</th><th>Wait</th></tr></thead>
      <tbody>{work.map(w=><tr key={w.id} data-who={w.id}>
        <th scope="row">{w.id}</th><td>{w.first}</td><td>{w.finish}</td><td>{w.used}</td><td>{w.delay}</td><td>{w.waiting}</td>
      </tr>)}</tbody>
    </table>
    {pinned&&<p>Pinned finish · {pinned.map(w=>w.id+' at '+w.finish).join(' · ')}</p>}
    <small>End is just after the last running tick. Ready counts ticks eligible without a CPU. Wait counts ticks blocked on input.</small>
  </div>;
}
export default function CpuLab({input,close}:ExperimentProps){
  const initial=defaults(input);
  const [p,configure]=useState(initial.p);
  const [pin,save]=useState<Parameters>();
  const [active,watch]=useState<Thread>('C');
  const board=useRef<HTMLDivElement>(null);
  const rows=useMemo(()=>dispatchTimeline(p),[p]);
  const pinned=useMemo(()=>pin?dispatchTimeline(pin):undefined,[pin]);
  const different=pinned?firstDifference(rows,pinned):-1;
  const {at,seek,controls,pause,manual}=usePlayback(rows.length);
  const step=rows[at];
  if(!step)return null;
  function change(next:Parameters,reset=false){
    seek(reset?0:Math.min(at,dispatchTimeline(next).length-1));
    configure(next);
  }
  const settings:Setting[]=[
    {label:'Logical CPUs',items:[[1,'1 CPU'],[2,'2 CPUs']],value:p.cpu,set:n=>change({...p,cpu:n===2?2:1})},
    {label:'Slice length',items:options(3,2),value:p.slice,set:n=>change({...p,slice:n===2?2:n===3?3:4})},
    {label:'C wakes at tick',items:delay,value:p.wake,set:n=>change({...p,wake:n})},
    {label:'C input boost',items:[[0,'Off'],[2,'+2 levels']],value:p.input===16?0:p.burst,disabled:p.input===16,
      set:n=>change({...p,burst:n===0?0:2})},
    {label:'A base',items:priorities,value:p.worker,set:n=>change({...p,worker:n===7?7:n===8?8:9})},
    {label:'B base',items:priorities,value:p.peer,set:n=>change({...p,peer:n===7?7:n===8?8:9})},
    {label:'C base',items:[...priorities,[16,'16 · Fixed']],value:p.input,
      set:n=>change({...p,input:n===16?16:n===7?7:n===8?8:9})},
  ];
  const decisions=[...new Map(step.changes.map(change=>[change.component,change])).values()];
  const summary=totals(rows);
  const total=summary.reduce((n,w)=>n+w.used,0);
  const actions=<div className="exp-controls cpu-pin">
    <button type="button" aria-pressed={!!pin} onClick={()=>{pause();save(pin?undefined:p);}}>
      <Icon name="copy" size={15}/>{pin?'Clear pin':'Pin schedule'}
    </button>
    {pin&&<>
      <button type="button" disabled={different<0} onClick={()=>seek(different)}>
        {different<0?'Same assignments':'First change · '+different}</button>
      <button type="button" onClick={()=>{save(p);change(pin);}}>Swap</button>
    </>}
  </div>;
  return <div className="cpu-lab" data-manual={!!manual}>
      <ActivityLink to={{type:'experiment',id:'cpu'}} pause={pause}/>
    <div className="cpu-presets">
      <div className="exp-controls">{Object.entries(presets).map(([name,values])=>
        <button key={name} type="button" aria-pressed={equal(p,values)} onClick={()=>change(values,true)}>{name}</button>)}
        <button type="button" onClick={()=>{save(undefined);watch('C');change(initial.p,true);}}>
          <Icon name="reset" size={15}/>Reset
        </button>
      </div>
      <div className="cpu-time"><b>{total} CPU ticks</b><span>{rows.length} elapsed</span>
        {pinned&&<small>Pin · {pinned.length} elapsed</small>}
      </div>
    </div>
    <div className="cpu-plan">
      <div className="cpu-workload">
        <Settings values={settings}/>
        {p.input===16&&<small>Base 16 is outside the boost range. The normal-class labels apply only to 7–9.</small>}
        <small>{equal(p,initial.p)?initial.message:
          'A and B start ready. Move the wake tick to see when C can join them.'}</small>
        <button type="button" className="exp-jump" onClick={()=>{
          board.current?.focus({preventScroll:true});board.current?.scrollIntoView({block:'start'});
        }}>Show timeline<Icon name="down" size={15}/></button>
      </div>
      <div className="cpu-main" tabIndex={-1} ref={board}>
        <div className="cpu-buttons">{controls}{actions}</div>
        <Schedule rows={rows} at={at} pinned={pinned} choose={seek} active={active}/>
        <small className="cpu-key">
          Select a tick or use ← →. Underlines track {active}. {pin?'Dots mark changes. A dash means that run has ended.':'Each row is one logical CPU.'}
          {(p.cpu===2||pin?.cpu===2)&&' A centered dot means idle.'}
        </small>
        {pin&&<small className="cpu-pinned"><b>Pinned</b> · {settingsText(pin)}</small>}
        <Processes frame={step} active={active} watch={id=>{pause();watch(id);}}/>
        <div className="cpu-readout" role="status" aria-atomic="true">
          <div><strong>Tick {at} → {at+1}</strong> · {assignment(step)}</div>
          {pinned&&<small>Pin · {assignment(pinned[at])}</small>}
          <div className="cpu-ready">Ready queue · {step.ready.length?step.ready.map(id=>id+' ('+step.threads[id].priority+')').join(' → '):'Empty'}</div>
          <p><b>{active} · {labels[active]}</b> · {inspectTick(step,active)}</p>
          <p>{step.changes.map(change=>change.text).join(' ')}</p>
        </div>
        <div className="exp-links">
          {decisions.map(change=><Inspect key={change.component} topic="priority-boost" id={change.component} close={close}/>)}
          {[...new Set(step.changes.map(change=>change.source))].map(id=><Reference key={id} id={id}/>)}
        </div>
      </div>
    </div>
    <details className="exp-notes" onToggle={e=>{if(e.currentTarget.open)pause();}}>
      <summary>End times, assumptions and scheduling rules</summary>
      <div className="cpu-about">
        <Summary rows={rows} compare={pinned}/>
        <div>
          <p>A and B are ready at time zero. C becomes ready at the chosen tick. The rows show which threads occupy logical processors during each interval. The thread buttons show remaining CPU work at the start of the selected interval. Choose a thread to follow it.</p>
          <p>This model picks the highest dynamic priority and rotates equal contenders. A higher priority can interrupt a slice. The optional input boost decreases after full slices. A base of 16 is included only to show the boundary for ordinary boosts.</p>
          <p>Ticks, workload, boost size and CPU assignments are illustrative. The model assigns idle CPUs in order. It starts ties at A, B, C, admits wakeups before requeuing expired threads, and gives a resumed thread a fresh slice. The highest-numbered CPU breaks ties between preemption candidates. A and C each need five ticks. B needs four. The run ends as soon as they finish.</p>
          <p>These threads stand in for work within one process for the time comparison. The base-16 example is a separate priority scenario. This exercise omits affinity, migration costs, interrupts, other threads and most priority adjustments. It cannot reconstruct your scheduler or predict elapsed milliseconds.</p>
        </div>
      </div>
      <div className="exp-links">
        {['threads','scquant','scboost','scpt','scuser'].map(key=><Reference key={key} id={key}/>)}
      </div>
    </details>
    <Example choices={effects(p)} pause={pause} close={close}/>
  </div>;
}
