import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { pagesetResult, align, afterCleanup, gapText, inspected, lengths, offsets, PAGE, pageName, pageRange, planMiB, UNIT } from '../../domain/pageset-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/pageset-figures.css';

type Picture=Drawing<'pageset'>;
type Chosen={chosen:0|1|2};
function Units({chosen}:Chosen){
  const [offset,set]=useState<number>(offsets[chosen]);
  const index=Math.floor(offset/PAGE);
  return <>
    <div className="pg-units" aria-hidden="true">
      {[0,1].map(unit=>
        <div key={unit} data-here={unit===Math.floor(offset/UNIT)}>
          <b>{unit*UNIT}</b>
          <div>{Array.from({length:UNIT/PAGE},(_,page)=>unit*UNIT+page*PAGE).map(base=>
            <span key={base} data-here={base/PAGE===index}/>)}</div>
        </div>)}
    </div>
    <label>Byte offset · {offset}
      <input type="range" min="0" max={2*UNIT-1} value={offset} onChange={e=>set(+e.currentTarget.value)}/>
    </label>
    <div className="pg-choose">
      <button type="button" disabled={!offset} onClick={()=>set(offset-1)}>−1 byte</button>
      <button type="button" onClick={()=>set(UNIT)}>64 KiB</button>
      <button type="button" disabled={offset===2*UNIT-1} onClick={()=>set(offset+1)}>+1 byte</button>
    </div>
    <Readout label={'Reserve '+align(offset,UNIT)+' · commit '+align(offset,PAGE)}>
      {'Two allocation units each contain 16 pages. The chosen byte lies '+offset%UNIT+' bytes into its unit and '+offset%PAGE+' bytes into its page.'}
    </Readout>
  </>;
}
function PageStrip({rows}:{rows:readonly string[]}){
  return <div className="pg-cards">
    {rows.map((state,i)=>
      <div key={pageName(i)} data-state={state}>
        <b>{pageName(i)}</b><span>{state}</span>
        <small>{i*PAGE}–{(i+1)*PAGE-1}</small>
      </div>)}
  </div>;
}
function Span({chosen}:Chosen){
  const [start,move]=useState(PAGE-1);
  const [length,resize]=useState<number>(lengths[chosen]);
  const {first,last,count,end}=pageRange(start,length);
  return <>
    <PageStrip rows={[0,1,2,3].map(i=>i>=first&&i<=last?'Committed':'Reserved')}/>
    <div className="pg-range" aria-hidden="true">
      <i style={{left:start/(4*PAGE)*100+'%',width:length/(4*PAGE)*100+'%'}}/>
    </div>
    <label>First byte · {start}
      <input type="range" min="0" max={2*PAGE} value={start} onChange={e=>move(+e.currentTarget.value)}/>
    </label>
    <label>Length · {length} {length===1?'byte':'bytes'}
      <input type="range" min="1" max={2*PAGE} value={length} onChange={e=>resize(+e.currentTarget.value)}/>
    </label>
    <Readout label={count+(count===1?' page':' pages')+' · '+count*4+' KiB committed'}>
      {'The first byte is on '+pageName(first)+' and the last byte ('+end+') is on '+pageName(last)+'. A commitment covers each entire page in this span.'}
    </Readout>
  </>;
}
const histories=['Untouched','Resident','Trimmed'] as const;
function Resident({chosen}:Chosen){
  const slot=inspected[chosen];
  const [state,set]=useState<number>(slot);
  return <>
    <div className="pg-residence">
      {histories.map((title,i)=>{
        const step=i===slot?state:i;
        return <div key={title} data-here={i===slot}>
          <b>{pageName(i)}</b><span>{histories[step]}</span><span>Valid {Number(step===1)}</span>
        </div>;
      })}
    </div>
    <div className="pg-choose">
      <button type="button" onClick={()=>set(1)} disabled={state===1}>Touch {pageName(slot)}</button>
      <button type="button" onClick={()=>set(2)} disabled={state!==1}>Trim {pageName(slot)}</button>
      <button type="button" onClick={()=>set(slot)} disabled={state===slot}>Restore</button>
    </div>
    <Readout label={'Page '+pageName(slot)+' · '+(state===1?'resident':'outside set')}>
      {state===1?'The example keeps this page in the working set after access. Try a trim to model the system removing it from the set.':state===0?'This page has a commitment. Its first access can cause a page fault and make it resident.':'This page remains committed after the trim. Valid is clear just as it is for an untouched page.'}
    </Readout>
  </>;
}
function Retained({chosen}:Chosen){
  const [plan,set]=useState<number>(chosen);
  const {remaining,states,held}=afterCleanup(plan);
  return <>
    <PageStrip rows={states}/>
    <ExploreOptions title="Compare cleanup plans" labels={['Middle','Decommit all','Release']} active={plan} choose={set}/>
    <Readout label={held+' held · '+remaining+' committed'}>
      {plan===0?'Two requested bytes at offsets 8191 and 8192 affect both middle pages.':plan===1?'At the original base, zero size with MEM_DECOMMIT decommits every page. The process retains all four addresses.':'Zero size with MEM_RELEASE returns the original reservation. All four pages are free.'}
    </Readout>
  </>;
}
function Headroom({chosen}:Chosen){
  const [growth,set]=useState(0);
  const extra=growth*512;
  const plan=planMiB(chosen);
  const limit=4096+extra;
  return <>
    <div className="pg-charge">
      <span>Committed now · 3,072 MiB</span>
      <div aria-hidden="true">
        <i style={{width:'60%'}}/>
        <i style={{width:plan/5120*100+'%'}}/>
        <b style={{left:limit/5120*100+'%'}}/>
      </div>
      <span>Proposed · {plan} MiB</span>
      <strong>Limit · {limit} MiB</strong>
    </div>
    <ExploreOptions title="Model a higher limit after paging file growth" labels={['Unchanged','+512 MiB','+1024 MiB']} active={growth} choose={set}/>
    <Readout label={gapText(limit-3072-plan)}>
      {'The new gap is '+(limit-3072)+' MiB before this proposal. The comparison is against the illustrated limit.'}
    </Readout>
  </>;
}

export function PageSetFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'units':return <Units chosen={chosen}/>;
      case 'span':return <Span chosen={chosen}/>;
      case 'resident':return <Resident chosen={chosen}/>;
      case 'retained':return <Retained chosen={chosen}/>;
      case 'headroom':return <Headroom chosen={chosen}/>;
    }
  }
  return <Probe summary={pagesetResult(picture)??''}>{panel()}</Probe>;
}
