import {ActivityLink} from './ActivityLink';
import { focusNextFrame } from './focus';
import {useMemo,useRef,useState} from 'react';
import {addresses,committed,historyLimit,memoryOps,memoryTrace,pageBytes,pageFacts,plan,queryPage,
  type MemoryFrame,type MemoryOp,type MemoryPlan,type Span} from '../../domain/simulation/virtual-pages.ts';
import {Example,Inspect,Reference,usePlayback,type ExampleChoice,type ExperimentProps} from './ExperimentControls';
import {Icon} from './Icon';
import '../styles/virtual-pages.css';

const sequences=['Boundary','Residency','Cleanup','Query','Empty'] as const;
const actions=['commit','touch','trim','decommit','query'] as const;
const whole=['reserve','both','release'] as const;
type Preset=typeof sequences[number];
const blocks=(n:number)=>n*4+' KiB';
const pretty=(n:number)=>n.toLocaleString('en-US');
const origin=(n:number)=>n*pageBytes;
const byteLabel=({offset,size}:Span)=>size===1?'Byte '+pretty(offset):'Bytes '+pretty(offset)+' – '+pretty(offset+size-1);
function initial(input:ExperimentProps['input']):{label:string;data:MemoryPlan;at:number}{
  const arg=Number(input?.value);
  switch(input?.topic){
    case 'memory':return {label:'Two pages · from VirtualAlloc',
      data:{...plan('Empty'),count:2,actions:[{op:arg===0x3000?'both':'reserve',offset:0,size:2*pageBytes}]},at:1};
    case 'vm-commit':return {label:'Boundary · from VirtualAlloc',data:plan('Boundary',arg),at:2};
    case 'vm-resident':return {label:'Residency · from QueryWorkingSetEx',data:plan('Residency',arg),at:3};
    case 'vm-decommit':return {label:'Cleanup · from VirtualFree',data:plan('Cleanup',arg),at:3};
    case 'regions':return {label:'Query · from VirtualQuery',data:plan('Query',arg),at:3};
    case 'working-set':return {label:'Residency',data:plan('Residency',1),at:2};
    default:return {label:'Boundary',data:plan('Boundary'),at:2};
  }
}
const startAt={Boundary:2,Residency:3,Cleanup:3,Query:3,Empty:0};
function choices(frame:MemoryFrame,selected:number):ExampleChoice[]{
  const p=frame.after.pages[selected];
  return [
    {topic:'vm-commit',label:frame.span.size===1?'One byte':frame.span.size===4098?'Past two':'Two bytes',
      reason:'Compare a fixed request at the last byte of page 0 in a fresh four-page reservation. A single byte beyond the boundary brings another page into the range.'},
    {topic:'memory',label:frame.op==='both'?'Reserve + commit':'Reserve',
      reason:'This example applies the allocation flags to a separate two-page block. A reservation alone leaves the addresses unavailable for reads.'},
    {topic:'vm-resident',label:p==='Resident'?'B · in use':p==='Trimmed'?'C · trimmed':'A · untouched',
      reason:'The sample has three committed pages. Compare the validity bit for a resident page with the two cases outside the working set.'},
    {topic:'vm-decommit',label:frame.op==='release'?'Release':frame.op==='decommit'&&frame.span.size===frame.after.pages.length*pageBytes?'All pages':'Middle',
      reason:'The cleanup example starts with four committed pages. Compare decommitting a range with releasing the whole allocation.'},
    {topic:'regions',label:selected>=7?'Page 7':selected>=3?'Page 3':'Page 0',
      reason:'This separate allocation has two reserved pages in the middle. The query reports how far the matching run extends from one chosen page.'},
  ];
}
function frameLabel(frame:MemoryFrame){
  return frame.op==='start'?'Start':memoryOps[frame.op]+(frame.refused?' · prevented':'');
}
function PageChart({frame,selected,choose,planned}:{frame:MemoryFrame;selected:number;choose(n:number):void;planned:number[]}){
  const {pages}=frame.after;
  const part=queryPage(frame.after,selected);
  const current=pages[selected];
  if(!part||!current)return null;
  return <section className="vp-map" aria-label="Page map">
    <div className="vp-cells" data-count={pages.length}>
      {pages.map((page,i)=>{
        const changed=frame.changed.includes(i);
        const request=planned.includes(i);
        const hit=frame.affected.includes(i);
        const label='Page '+i+' · '+page;
        return <button type="button" key={String(origin(i))} data-page={page} data-changed={changed} data-hit={hit}
          data-planned={request} aria-pressed={selected===i} onClick={()=>choose(i)}
          aria-label={label+(changed?' · changed':'')+(request?' · in range':'')}>
          <b>Page {i}</b><small>+{pretty(origin(i))}</small>
          <span className="vp-rows" aria-hidden="true">
            <span data-has={page!=='Free'}>Address</span>
            <span data-has={committed(page)}>Commit</span>
            <span data-has={page==='Resident'}>In set</span>
          </span>
          <strong>{page}</strong>
          <small>{changed?'Changed':hit?'Visited':'Unchanged'}</small>
        </button>;
      })}
    </div>
    <small>Page starts are byte offsets. The gold strip marks the range in the controls. Choose a page to inspect it.</small>
    <div className="vp-inspect">
      <div><b>Page {selected}</b> · {byteLabel({offset:origin(selected),size:pageBytes})}</div>
      <code>{part.state}{committed(current)?' · PAGE_READWRITE':''}</code>
      <span>Matching run from here · {part.limited?'at least ':''}{pretty(part.bytes)} bytes</span>
      <span>Working set · {part.working?'In set':committed(current)?'Outside set':'No committed page'}</span>
    </div>
  </section>;
}
function Totals({frame,prior}:{frame:MemoryFrame;prior:MemoryFrame|undefined}){
  const facts=pageFacts(frame.after);
  const old=pageFacts((prior??frame).after);
  const labels={space:'Address range',used:'Commit charge',working:'Working set',faults:'Soft faults'};
  return <div className="vp-totals">
    {(['space','used','working','faults'] as const).map(k=>{
      const delta=facts[k]-old[k];
      const form=k==='faults'?String:blocks;
      return <div key={k} data-delta={delta!==0}>
        <small>{labels[k]}</small>
        <b>{form(facts[k])}</b>
        <small>{delta?(delta<0?'−':'+')+form(Math.abs(delta)):'No change'}</small>
      </div>;
    })}
  </div>;
}

export default function VirtualPages({input,close}:ExperimentProps){
  const seed=useMemo(()=>initial(input),[input]);
  const [track,load]=useState(seed.data);
  const [name,label]=useState(seed.label);
  const [offset,start]=useState(String(track.span.offset));
  const [size,setLength]=useState(String(track.span.size));
  const [selected,choose]=useState(track.page);
  const frames=useMemo(()=>memoryTrace(track),[track]);
  const {controls,manual,at,seek,pause}=usePlayback(frames.length,seed.at);
  const scene=useRef<HTMLDivElement>(null);
  const tool=useRef<HTMLDivElement>(null);
  const frame=frames[at];
  const entries=frames.map((frame,ordinal)=>({frame,ordinal}));
  if(!frame)return null;
  const capacity=pageBytes*track.count;
  const range={offset:Number(offset),size:Number(size)};
  const fromOK=/^\d{1,5}$/.test(offset)&&range.offset<capacity;
  const lengthOK=/^\d{1,5}$/.test(size)&&range.size>=1&&range.size<=capacity-range.offset;
  const planned=fromOK&&lengthOK?addresses(track.count,range):[];
  const full=at>=historyLimit;
  function focus(ref:HTMLDivElement|null){
    ref?.focus({preventScroll:true});
    ref?.scrollIntoView({block:'start'});
  }
  function edit(span:Span){
    pause();start(String(span.offset));setLength(String(span.size));
  }
  function replace(data:MemoryPlan,where:number,title:string){
    load(data);edit(data.span);choose(data.page);label(title);seek(where,data.actions.length);
  }
  function change(preset:Preset){
    replace(plan(preset,preset==='Residency'?2:preset==='Query'?3:0),startAt[preset],preset);
  }
  function apply(op:MemoryOp){
    if(full)return;
    if(op==='query'?!fromOK:actions.some(x=>x===op)&&!planned.length)return;
    const action={op,offset:fromOK?range.offset:0,size:lengthOK?range.size:1};
    const list=[...track.actions.slice(0,at),action];
    const page=fromOK&&!whole.some(v=>v===op)?Math.floor(range.offset/pageBytes):selected;
    load({...track,actions:list});label('My sequence');choose(page);
    seek(list.length,list.length);
    if(innerWidth<=825)focusNextFrame(()=>focus(scene.current));
  }
  function button(op:MemoryOp,blocked=false){
    return <button type="button" key={op} disabled={full||blocked} onClick={()=>apply(op)}>{memoryOps[op]}</button>;
  }
  const directive=track.actions[at];
  return <div className="vp-lab" data-manual={!!manual}>
      <ActivityLink to={{type:'experiment',id:'memory'}} pause={pause}/>
    <div className="exp-controls vp-presets">
      {sequences.map(s=><button type="button" key={s} aria-pressed={s===name} onClick={()=>change(s)}>{s}</button>)}
      <button type="button" onClick={()=>replace(seed.data,seed.at,seed.label)}><Icon name="reset" size={15}/>Reset</button>
    </div>
    <div className="vp-grid">
      <div className="vp-scene" ref={scene} tabIndex={-1}>
        <div className="vp-time">
          <select aria-label="Memory step" value={at} onChange={e=>seek(+e.target.value)}>
            {entries.map(({frame,ordinal})=><option key={ordinal} value={ordinal}>{ordinal} · {frameLabel(frame)}</option>)}
          </select>
          {controls}
        </div>
        <div className="vp-name"><b>{name}</b> · {track.count} pages of 4 KiB · {at} / {frames.length-1}
          {directive&&<span> · Next · {memoryOps[directive.op]}</span>}</div>
        <Totals frame={frame} prior={frames[at-1]}/>
        <PageChart frame={frame} selected={selected} planned={planned} choose={i=>{pause();choose(i);}}/>
        <div className="vp-feedback" role="status" data-refused={frame.refused} aria-atomic="true">
          <h4>{frame.title}</h4>
          {frame.op!=='start'&&<small>{frame.op==='query'?'Query at ':frame.op==='release'?'Whole block · ':''}{byteLabel(frame.span)}
            {frame.affected.length>0&&' · '+(frame.affected.length===1?'Page ':'Pages ')+frame.affected.join(', ')}</small>}
          <p>{frame.body}</p>
        </div>
        <div className="exp-links">
          <button type="button" className="exp-jump" onClick={()=>{pause();focus(tool.current);}}>Change range<Icon name="down" size={15}/></button>
          <Inspect topic={frame.topic} id={frame.component} close={close}/><Reference id={frame.source}/>
        </div>
      </div>
      <div className="vp-tools" ref={tool} tabIndex={-1}>
        <h4>Try a different operation</h4>
        {full?<p className="warning">This sequence has 32 actions. Step back or reset to start another branch.</p>:
          <small>{directive?'An action here replaces the remaining steps. Reset returns to the starting example.':'Add an action to this sequence.'}</small>}
        <div className="vp-inputs">
          <label>Start byte<input type="text" inputMode="numeric" maxLength={5} value={offset}
            aria-invalid={!fromOK} onChange={e=>{pause();start(e.target.value);}}/></label>
          <label>Byte count<input type="text" inputMode="numeric" maxLength={5} value={size}
            aria-invalid={!lengthOK} onChange={e=>{pause();setLength(e.target.value);}}/></label>
        </div>
        <div className="vp-choices">
          <button type="button" onClick={()=>edit({offset:origin(selected),size:pageBytes})}>Use page {selected}</button>
          <button type="button" onClick={()=>edit({offset:pageBytes-1,size:2})}>Cross edge</button>
          <button type="button" onClick={()=>edit({offset:0,size:capacity})}>All bytes</button>
        </div>
        <div className="vp-range" aria-live="polite">
          {!fromOK?'Start at a byte from 0 to '+pretty(capacity-1)+'.':!lengthOK?
            'Use 1 to '+pretty(capacity-range.offset)+' bytes.':
            <>{byteLabel(range)}<br/>{planned.length===1?'Page ':'Pages '}{planned.join(', ')} · {blocks(planned.length)} spanned</>}
        </div>
        <div className="vp-ops">
          {actions.map(key=>button(key,key==='query'?!fromOK:!planned.length))}
        </div>
        <small>Query uses the start byte only. Touch reads once per page. Trim models a memory manager decision.</small>
        <h4>Whole allocation</h4>
        <div className="vp-ops">{whole.map(key=>button(key))}</div>
        <button type="button" className="exp-jump" onClick={()=>focus(scene.current)}>Back to pages<Icon name="up" size={15}/></button>
      </div>
    </div>
    <details className="exp-notes" onToggle={e=>{if(e.currentTarget.open)pause();}}>
      <summary>Setup, assumptions and page states</summary>
      <p>This is one fictional private allocation with ordinary 4 KiB pages. It begins at an aligned address. We display byte offsets from that base. Every committed page has read/write protection. Commit charge and residency totals cover just these pages. Soft faults accumulate across this one sequence.</p>
      <p>Each range includes its first byte and stops before start plus count. A 2-byte request at 4,095 covers the last byte of page 0 and the first of page 1. Commit and decommit cover both pages. Recommitting an already committed page does not reset it. A decommitted page must be committed again before use.</p>
      <p>Untouched and trimmed pages are committed but outside the working set. This model assumes no prefetch, one demand-zero fault on first touch and a soft fault on reuse of a trimmed transition page. Software can encounter other outcomes, including a hard fault. No physical addresses, disk contents or real system load are inferred.</p>
      <p>VirtualQuery groups forward from the containing page. The model displays the matching bytes within this block. The query size is independent of the number of bytes returned in the information buffer. QueryWorkingSetEx addresses a different question about each individual page.</p>
      <div className="exp-links">
        {['alloc','vmfree','pagestate','residency','vmquery','meminfo','vmres','vmresbits','perfinfo'].map(key=><Reference id={key} key={key}/>)}
      </div>
    </details>
    <Example choices={choices(frame,selected)} pause={pause} close={close}/>
  </div>;
}
