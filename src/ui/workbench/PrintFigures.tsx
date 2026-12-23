import {useState} from 'react';
import {
  jobList, limits, locateInk, paperQueries, printRuns, sheet, snapshots, submission, type PrintDrawing,
} from '../../domain/print-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {Icon} from './Icon';
import '../styles/print-figures.css';

type Choice={chosen:Drawing<'printing'>['chosen']};

function Paper({chosen}:Choice){
  const [show,set]=useState(false);
  const query=paperQueries[chosen];
  return <>
    <div className="print-lists">
      {paperQueries.map(({name,items},i)=><div key={name} data-active={chosen===i}>
        <b>{name}</b>
        <div>{items.map((item,k)=><span key={item}>{show?item:'#'+(k+1)}</span>)}</div>
      </div>)}
    </div>
    <div role="status" className="chip-readout">
      <b>{query.name} · {query.items.length} × {query.unit}</b>
      <span>{show?'The names below the selectors describe the prepared printer. Bin IDs are represented by tray labels.':'The null output argument asks only for a count. Each box represents one entry.'}</span>
    </div>
    <button type="button" aria-pressed={show} onClick={()=>set(!show)}>
      <Icon name="list" size={15}/>{show?'Return to counts':'Reveal fixture entries'}
    </button>
  </>;
}

function Area({chosen}:Choice){
  const [column,move]=useState([0,sheet.left-1,sheet.left][chosen]??0);
  const zone=locateInk(column);
  const {width,height,left,top,printable,rows}=sheet;
  const box=chosen===0?[0,width]:chosen===1?[0,left]:[left,left+printable];
  const first=box[0]??0,last=box[1]??0;
  return <>
    <div className="print-area">
      <svg viewBox="-100 -170 5300 7010" aria-hidden="true">
        <rect width={width} height={height} rx="50" fill="var(--subtle)" stroke="var(--ink2)" strokeWidth="46"/>
        <rect x={left} y={top} width={printable} height={rows} fill="var(--selected)" stroke="var(--link)" strokeWidth="34" strokeDasharray="75 60"/>
        <path d="M650 1000h2400M650 1560h3800M650 1900h3260M650 2240h3700M650 2580h2730M650 2920h3700M650 3260h3420M650 3600h3600M650 3940h2140" fill="none" stroke="var(--ink2)" opacity=".58" strokeWidth="117"/>
        <path d={'M'+first+' 5650v460m0 -230H'+last+'m0 -230v460'} stroke="var(--boundary)" strokeWidth="80"/>
        <path d={'M'+column+' -120v6860'} stroke="var(--driver)" strokeWidth="72"/>
        <circle cx={column} cy="5000" r="92" fill="var(--driver)"/>
      </svg>
      <div>
        <b>Letter · 600 dpi</b>
        <span data-active={chosen===0}>5100 total</span>
        <span data-active={chosen===1}>150 left</span>
        <span data-active={chosen===2}>4800 usable</span>
        <span>{width-left-printable} right</span>
      </div>
    </div>
    <div role="status" className="chip-readout">
      <b>Column {column} · {zone}</b>
      <span>Printable columns {left}–{left+printable-1} · zero-based</span>
    </div>
    <input type="range" min={0} max={width-1} value={column} aria-label="Sheet column"
      aria-valuetext={column+' · '+zone} onChange={e=>move(Number(e.target.value))}/>
    <div className="print-jumps">
      {limits.map(n=><button type="button" key={n} onClick={()=>move(n)} aria-pressed={column===n}>{n}</button>)}
    </div>
  </>;
}

function DocumentRun({chosen}:Choice){
  const [at,set]=useState(0);
  const run=printRuns[chosen];
  const steps=submission(run.pages);
  return <>
    <b>{run.name} · {run.job?'Job '+run.job:'No job identifier'}</b>
    <ol className="print-submission" aria-label="Document submission">
      {steps.map((step,index)=><li key={step} data-phase={index===at?'active':index<at?'done':'next'}
        aria-current={index===at?'step':undefined}>
        <span>{index+1}</span>{step}
      </li>)}
    </ol>
    <div role="status" className="chip-readout">
      <b>{steps[at]}</b>
      <span>{!run.job?'The caller stops here. No page can begin.':at===steps.length-1?'Document submission is complete. Physical output remains unknown.':at===0?'One identifier covers all pages.':'The same document remains open as the page sequence advances.'}</span>
    </div>
    {run.job>0 && <div className="figure-choices">
      <button type="button" disabled={!at} onClick={()=>set(0)}>First call</button>
      <button type="button" disabled={at+1>=steps.length} onClick={()=>set(at+1)}>Next call<Icon name="next" size={14}/></button>
    </div>}
  </>;
}

function Printer({chosen}:Choice){
  const [compare,set]=useState(false);
  const printer=snapshots[chosen];
  return <>
    {snapshots.map(({name,queue,status},i)=>compare || chosen===i?<div key={name} className="printer-record" data-active={chosen===i}>
      <b>{name} · {status}</b>
      <div className="print-ids">{queue.length?queue.map(job=><span key={job}>#{job}</span>):'Empty queue'}</div>
      <span>cJobs = {queue.length}</span>
    </div>:null)}
    <div role="status" className="chip-readout">
      <b>{printer.name} · {printer.status}</b>
      <span>{compare?'Compare conditions with queued work in the three snapshots. The code still reads the highlighted record.':'The flag describes the printer. Each numbered tile represents one job.'}</span>
    </div>
    <button type="button" aria-pressed={compare} onClick={()=>set(!compare)}>{compare?'Selected snapshot only':'Compare all printers'}</button>
  </>;
}

function Jobs({chosen}:{chosen:Drawing<'jobs'>['chosen']}){
  const [count,set]=useState(2);
  const jobs=jobList(chosen,count);
  return <>
    <b>Studio · FirstJob = {chosen}</b>
    <div className="print-orders">
      {snapshots[0].queue.map((job,i)=><div key={job} data-included={jobs.includes(job)}>
        <span>Pos {i}</span><b>#{job}</b>
        <span>{jobs.includes(job)?'In':'Out'}</span>
      </div>)}
    </div>
    <span>Compare a different request size</span>
    <div className="figure-choices">
      {[1,2,3,4].map(n=><button type="button" key={n} aria-pressed={count===n} onClick={()=>set(n)}>{n}</button>)}
    </div>
    <div role="status" className="chip-readout">
      <b>{count} requested · {jobs.length} returned</b>
      <span>{jobs.map(id=>'#'+id).join(' · ')}{count!==2?' · Comparison only. Code requests two.':''}</span>
    </div>
  </>;
}

export function PrintFigure({picture}:{picture:PrintDrawing}){
  return <div className="print-figure">
    {picture.kind==='jobs'?<Jobs chosen={picture.chosen}/>:
      picture.scene==='paper'?<Paper chosen={picture.chosen}/>:
      picture.scene==='area'?<Area chosen={picture.chosen}/>:
      picture.scene==='submission'?<DocumentRun chosen={picture.chosen}/>:
      <Printer chosen={picture.chosen}/>}
  </div>;
}
