import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';

export function Topology({picture}:{picture:Drawing<'topology'>}) {
  const {relation}=picture;
  const [cpu,select]=useState(0);
  const core=cpu<2?'A':'B';
  const name=relation==='cache'?'Caches':relation==='core'?'Cores':'Package';
  return <div className="chip-figure">
    <div className="chip-package" data-counted={relation==='package'}>
      <div className="chip-title"><Icon name="chip" size={17}/> Package 0 <span>Count · {name}</span></div>
      <div className="chip-l3" data-counted={relation==='cache'}>L3 · all 4 logical processors</div>
      <div className="chip-grid">
        {['A','B'].map((label,n)=><div key={label} className="chip-core" data-counted={relation==='core'} data-path={core===label}>
          <strong>Core {label}</strong>
          <div className="chip-l2" data-counted={relation==='cache'}>L2</div>
          <div className="chip-pair">
            <div data-counted={relation==='cache'}>L1 D</div><div data-counted={relation==='cache'}>L1 I</div>
          </div>
          <div className="chip-pair">
            {[2*n,2*n+1].map(i=><button type="button" key={'LP'+i} aria-label={'Logical processor '+i}
              onClick={()=>select(i)} aria-pressed={cpu===i}>LP {i}</button>)}
          </div>
        </div>)}
      </div>
    </div>
    <small>Double outline · records returned. Choose a logical processor to follow its sharing relationships.</small>
    <div className="chip-readout" role="status">
      <b>LP {cpu} → core {core}</b> · Shares the L1 data, L1 instruction and L2 caches with LP {cpu%2?cpu-1:cpu+1}.
      All four share L3.
    </div>
  </div>;
}

export function ProcessorGroups({picture}:{picture:Drawing<'processors'>}){
  const {scope,sizes}=picture;
  return <div className="processor-groups">
    {sizes.map((count,index)=>{
      const included=scope==='all'||index===(scope==='first'?0:scope==='second'?1:-1);
      return <div key={'group'+String(index)} data-included={included}>
        <b>Group {index}{included&&<Icon name="check" size={15}/>}</b>
        <span className="cpu-cells" aria-hidden="true">
          {Array.from({length:count},(_,i)=><i key={'core'+String(i)}/>)}
        </span>
        <span>{count} active · {included?'counted':'excluded'}</span>
      </div>;
    })}
    <small>{scope==='absent'?'No group 2 on this machine. Both groups still have active processors.':
      'Each square represents one active logical processor. A tick identifies a group included in the count.'}</small>
  </div>;
}

export function ResidentSet({picture}:{picture:Drawing<'residency'>}){
  const {captures,chosen}=picture;
  const [probe,inspect]=useState(chosen);
  const rows=[
    {field:'currentMiB',label:'Current',color:'var(--link)'},
    {field:'peakMiB',label:'Peak',color:'var(--boundary)'},
    {field:'privateMiB',label:'Private',color:'var(--complete)'},
  ] as const;
  const max=Math.max(1,...captures.flatMap(row=>Object.values(row)));
  const dx=114;
  const y=(value:number)=>108-96*value/max;
  const snapshot=captures[probe];
  if(!snapshot)return null;
  return <div className="residency">
    <div className="snapshot-keys">
      {rows.map((row,i)=><span style={{color:row.color}} key={row.field}><span aria-hidden="true">{['●','□','◆'][i]} </span>{row.label} · {snapshot[row.field]}</span>)}
    </div>
    <svg viewBox="0 0 344 117" aria-hidden="true">
      {[12,36,60,84,108].map(height=>
        <path key={height} d={'M2 '+height+'H342'} stroke="var(--border)" strokeDasharray="3 4"/>)}
      <rect x={dx*chosen+12} width={90} y={4} height={108} rx={6} fill="var(--selected)"/>
      <path d={'M'+(probe*dx+57)+' 0v116'} stroke="var(--ink2)" strokeWidth="2" strokeDasharray="2 3"/>
      {rows.map(({field,color})=><g key={field} stroke={color} fill="none">
        <polyline points={captures.map((c,i)=>(dx*i+57)+','+y(c[field])).join(' ')}
          strokeWidth="2.5" strokeDasharray={field==='peakMiB'?'7 4':field==='privateMiB'?'2 3':undefined}/>
        {captures.map((row,i)=><g key={'capture'+String(i)} transform={'translate('+(dx*i+57)+','+y(row[field])+')'}
          strokeWidth={probe===i?3:1.6} fill={probe===i?color:'var(--bench)'}>
          {field==='peakMiB'?<rect x="-6" y="-6" width="12" height="12" fill="none"/>:
            field==='privateMiB'?<path d="M0 -6 6 0 0 6 -6 0z"/>:<circle r="3.5"/>}
        </g>)}
      </g>)}
    </svg>
    <div className="snapshot-buttons">
      {['Before touch','After touch','After trim'].map((name,i)=><button type="button" key={name}
        aria-label={'Inspect '+name.toLowerCase()} aria-pressed={probe===i} onClick={()=>inspect(i)}>
        {i===chosen&&<span className="sr">Selected capture · </span>}{name}</button>)}
    </div>
    <div role="status" className="chip-readout">Capture {probe+1} {probe===chosen?'· lab input':'· comparison'} · {snapshot.currentMiB} MiB resident,
      peak {snapshot.peakMiB} MiB, private commitment {snapshot.privateMiB} MiB.
    </div>
    <small>Values in MiB. Compare captures without editing the snippet. The three counters overlap and should never be summed.</small>
  </div>;
}

export function PoolSizes({picture}:{picture:Drawing<'pools'>}){
  const {paged,nonpaged,field}=picture;
  return <div className="pool-sizes">
    <div className="pool-total" data-included={field==='total'}>Total · {paged+nonpaged} MiB</div>
    <div className="pool-grid" style={{gridTemplateColumns:paged+'fr '+nonpaged+'fr'}}>
      <div data-included={field!=='nonpaged'}><b>Paged</b>{paged} MiB</div>
      <div data-included={field!=='paged'}><b>Nonpaged</b>{nonpaged} MiB</div>
    </div>
    <small>One MiB contains 256 of these 4 KiB pages. The upper bar already includes both lower bars.</small>
  </div>;
}
