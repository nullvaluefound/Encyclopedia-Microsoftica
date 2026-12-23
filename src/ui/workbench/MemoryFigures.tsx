import { useState } from 'react';
import { boundaryProbes, locateByte, matchingRun, rangeLayout } from '../../domain/page-range.ts';
import { Icon } from './Icon';

export function Reservation({committed}:{committed:boolean}){
  return <div className="alloc-figure">
    <strong>8 KiB reserved</strong>
    <div className="alloc-range">
      {[1,2].map(i=><div key={i} data-committed={committed}>
        <span>Page {i} · 4 KiB</span>
        <b>{committed?'Committed':'Reserved only'}</b>
        <span><Icon name={committed?'check':'close'} size={15}/>First write</span>
      </div>)}
    </div>
    <small>{committed?'Writable in this example. A first reference may still require a page fault.':
      'Virtual addresses are set aside. Commit the pages before writing to them.'}</small>
  </div>;
}

export function ByteSpan({length,base}:{length:number;base:number}){
  const [index,choose]=useState(length-1);
  const pages=rangeLayout(length,base);
  const {at,page,offset}=locateByte(length,index,base);
  return <div className="span-figure">
    <div className="span-track">
      {pages.map(row=><div key={row.number} data-here={page===row.number}>
        <b>Page {row.number+1}</b>
        <svg aria-hidden="true" viewBox="0 0 86 72">
          <rect x="1" y="1" width="84" height="70" rx="3" fill="var(--bench)" stroke="var(--border)"/>
          {Array.from({length:7},(_,i)=><path key={'grid'+String(i)} d={'M2 '+(10+8.5*i)+'h82'}
            stroke="var(--subtle)" fill="none"/>)}
          {row.count>0&&<rect x="2" y={2+68*row.offset/4096} width="82" height={Math.max(1,68*row.count/4096)}
            fill="var(--link)" opacity=".7"/>}
          {page===row.number&&<path d={'M0 '+(2+68*offset/4096)+'H86'} stroke="var(--ink)" strokeWidth="2"/>}
        </svg>
        <span>{row.count} B</span>
      </div>)}
    </div>
    <label>Byte {at+1} of {length}
      <input aria-label="Inspect buffer byte" type="range" min={1} max={length}
        value={at+1} disabled={length===1} onChange={e=>choose(e.target.valueAsNumber-1)}/>
    </label>
    <div className="actions">
      {boundaryProbes(length,base).map(([i,label])=><button type="button" key={'byte'+i}
        aria-pressed={i===at} onClick={()=>choose(i)}>{label}</button>)}
    </div>
    <div role="status" className="chip-readout">
      <b>Page {page+1} · offset {offset}</b> · Buffer offset {at}
    </div>
    <small>Page offsets run from 0 to 4,095. Filled bands show the buffer, with a minimum thickness of one pixel. A line marks the chosen byte.</small>
  </div>;
}

export function RegionRun({number}:{number:number}) {
  const {start,pages,end,count}=matchingRun(number);
  return <div className="region-run">
    <div className="run-pages">
      {pages.map((committed,i)=><div key={'page'+String(i)} data-included={i>=start&&i<end} data-committed={committed}>
        <b>{i}</b><span>{committed?'C':'R'}</span>
        <span>{i===start?<Icon name="up" size={16}/>:i===end?'×':''}</span>
      </div>)}
    </div>
    <div className="chip-readout">Starts at page {start} · {count} × 4 KiB = {count*4} KiB</div>
    <small>C · committed. R · reserved. The address is 64 bytes into page {start}.
      The query counts forward from the beginning of that page {end===8?'to the end of this allocation.':'and stops before page '+end+'.'}</small>
  </div>;
}

export function MappingView({amount}:{amount:number}) {
  const size=amount||64;
  const valid=size<=64;
  return <div className="mapping-view">
    <div className="mapping-track">
      <div>0</div><div>64</div><div>128<span>192</span></div>
      <span>Mapping · 128 KiB</span>
      <b style={{width:100*size/192+'%'}} data-fits={valid}><span className="sr">{size} KiB requested</span></b>
    </div>
    <div className="chip-readout">Start 64 KiB → requested end {64+size} KiB</div>
    <small>{!amount?'Zero asks for all remaining bytes. ':''}{valid?'The last byte in view has offset '+((64+size)*1024-1)+'.':
      'The requested end exceeds the mapping. The lower bar shows why the view cannot be created.'}</small>
  </div>;
}
