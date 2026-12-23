import { rectangles, sampleCounts, sampleTime, slotNames, type Machine, type ProgramFrame } from '../../domain/simulation/program.ts';
import { Icon } from './Icon';
import '../styles/program-boards.css';

type Picture={m:Machine;before:Machine;frame:ProgramFrame|undefined};

export function PaintBoard({m,frame}:Picture){
  const region=m.clip||m.pending;
  const label=m.clip?'Current clip':m.pending?'Pending region':frame?.step.op==='closePaint'?'Painted':'No update';
  const box=m.pending===2?70:10;
  const topEdge=m.pending===2?22:12;
  const isBound=frame?.step.op==='readBounds';
  const bits=([1,2] as const);
  return <div className="paint-board">
    <svg viewBox="0 0 280 132" role="img" aria-label={label+' · '+(rectangles[region]??'')+(region===3?' with a clean gap':'')}>
      <g transform="translate(4 4) scale(2)">
        <rect width="110" height="62" rx="2" stroke="var(--control)" fill="var(--panel)"/>
        {bits.map((bit,i)=><g key={bit} transform={'translate('+(10+i*60)+' '+(12+i*10)+')'}>
          <rect width="30" height="30" className="paint-region"
            stroke={region&bit?m.clip?'var(--complete)':'var(--warning)':'var(--control)'}
            fill={region&bit?m.clip?'var(--complete)':'var(--warning)':'transparent'} fillOpacity=".18"/>
          <text x="15" y="18" fontSize="8" fill="var(--ink)" textAnchor="middle">{i}</text>
        </g>)}
        {isBound&&m.pending!==0&&<rect x={box-1} y={topEdge-1} width={m.pending===3?92:32} height={m.pending===3?42:32}
          fill="none" strokeWidth=".85" stroke="var(--link)" strokeDasharray="3 1.5"/>}
      </g>
      <text x="231" y="20" fill="var(--ink2)" fontSize="12">Area</text>
      {bits.map((bit,i)=><g key={bit} transform={'translate(231 '+(34+i*35)+')'}>
        <rect width="15" height="15" rx="2" stroke="var(--control)" fill={region&bit?m.clip?'var(--complete)':'var(--warning)':'var(--bench)'}/>
        <text x="24" y="13" fontSize="13" fill="var(--ink)">{i}</text>
      </g>)}
    </svg>
    <small>{label} · {m.clip?'Pending region clear':isBound?rectangles[m.pending]:m.pending?'Awaiting paint':'Canvas idle'}</small>
  </div>;
}

export function RateBoard({m}:Picture){
  const visible=sampleTime.slice(0,m.sample);
  const plotted=visible.map((t,i)=>({x:30+76*t,y:105-4.6*((sampleCounts[i]??40)-40),count:sampleCounts[i],t}));
  return <div className="rate-board">
    <svg viewBox="0 0 288 144" role="img" aria-label={plotted.length?
      'Raw counter · '+plotted.map(p=>p.count+' at '+p.t+' seconds').join(', '):'No samples collected yet'}>
      <path d="M30 15V108H270M30 61H270M30 15H270" fill="none" stroke="var(--control)"/>
      <g fill="var(--ink2)" fontSize="12" textAnchor="middle">
        {[40,50,60].map(n=><text key={n} x="13" y={111-4.6*(n-40)}>{n}</text>)}
        {[0,1,2,3].map(n=><text key={n} x={30+76*n} y="128">{n}s</text>)}
      </g>
      {plotted.map(({x,y,count,t},i)=>{
        const p=plotted[i-1];
        const highlight=!!m.rate&&i===plotted.length-1;
        return <g key={t}>
          {p&&<path className="rate-rise" d={'M'+p.x+' '+p.y+'L'+x+' '+y} pathLength="1"
            stroke={highlight?'var(--complete)':'var(--link)'} strokeWidth={highlight?3:2}/>}
          <circle cx={x} cy={y} r={4} fill="var(--link)" stroke="var(--panel)"/>
          <text x={x} y={y-9} textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--ink)">{count}</text>
        </g>;
      })}
      {m.rate>0&&<text x="251" y="98" fontSize="14" textAnchor="end" fill="var(--complete)">{m.rate} events/s</text>}
      {!m.sample&&<text x="149" y="53" fill="var(--ink)" fontSize="13" textAnchor="middle">Collect the baseline</text>}
    </svg>
    <small>Raw count · Elapsed time in seconds</small>
  </div>;
}

export function PipeBoard({m,before,frame}:Picture){
  const reading=frame?.step.op==='readPiece',start=8-before.pipe.join('').length;
  return <div className="pipe-board">
    <div>{['ATLAS','MAP'].map((word,j)=><div key={word}><small>Message {j+1}</small>
      <div>{word.split('').map((letter,i)=>{
        const index=i+(j?5:0);
        const copied=!!frame&&frame.kind!=='stopped'&&index>=start&&index<start+m.fragment.length;
        return <b key={word.slice(0,i+1)} data-out={index<8-m.pipe.join('').length} data-new={copied}>{letter}</b>;
      })}</div>
    </div>)}</div>
    <span><Icon name={reading?'arrow':'inspector'} size={16}/>{!frame?'Ready':frame.kind==='stopped'?'Stopped':reading?'Read':'Preview'} · {m.fragment||'Empty'}</span>
  </div>;
}

export function SlotBoard({m,before,frame}:Picture){
  const read=frame?.step.op==='slotRead'||frame?.step.op==='slotError';
  return <div className="slot-board">
    <div className="program-tiles">
      <div data-lit={!m.freed} data-change={m.freed!==before.freed}>
        <small>TLS index</small><b>{m.freed?'Released':'Allocated'}</b></div>
      <div data-lit={!m.freed&&!!m.slot} data-change={before.slot!==m.slot||read}>
        <small>This thread</small><b>{m.freed?'—':slotNames[m.slot]}</b></div>
      <div data-lit={read&&frame?.kind!=='stopped'}>
        <small>Last error</small><b>{read&&frame?.kind!=='stopped'?'0':'—'}</b></div>
    </div>
    <small>A and B have separate owners</small>
  </div>;
}

export function BatchBoard({m,before}:Picture){
  return <div className="program-tiles batch-board">
    {['A','B','C'].map((name,i)=>{
      const owned=m.held.indexOf(name);
      return <div key={name} data-lit={owned>=0}
        data-change={owned!==before.held.indexOf(name)}>
        <small>Row {name}</small>
        <Icon name={owned>=0?'note':i<m.row?'check':'list'} size={22}/>
        <b>{owned>=0?'Slot '+owned:i<m.row?'Released':'Waiting'}</b>
      </div>;
    })}
  </div>;
}

export function OwnershipBoard({m,before}:Picture){
  return <div className="program-tiles refs-board">
    <div data-lit={m.original} data-change={m.original!==before.original}>
      <small>Original</small><Icon name="cube" size={24}/><b>{m.original?'1 owed':'Released'}</b>
    </div>
    <div data-lit={m.views>0} data-change={m.views!==before.views}>
      <small>Queried view</small>
      <div className="ref-meter">{Array.from({length:16},(_,i)=>i).map(n=><i key={n} data-lit={n<m.views}/>)}</div>
      <b>{m.views} owed</b>
    </div>
  </div>;
}
