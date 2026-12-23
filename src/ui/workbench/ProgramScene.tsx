import type { Program } from '../../domain/content/catalog-schema.ts';
import { cardText,records,captureSizes,pageLabels,type Machine,type ProgramFrame } from '../../domain/simulation/program.ts';
import { PaintBoard, RateBoard, PipeBoard, SlotBoard, BatchBoard, OwnershipBoard } from './ProgramBoards';
import { WalkBoard, MutexBoard, BoundsBoard, BstrBoard, IndicatorBoard, LinesBoard } from './StateBoards';
import { deviceLabel,wrapNames } from '../../domain/simulation/program.ts';
import { Icon } from './Icon';
import { FlowBoard,flowLabel } from './FlowBoards';
import '../styles/program-scenes.css';

const ticks=Array.from({length:9},(_,i)=>i);
const offsets=Array.from({length:cardText.length+1},(_,i)=>i);
const depths=Array.from({length:16},(_,i)=>i);
const mark=(value:boolean)=>value?'Signaled':'Clear';
export function stateLabel(id:Program['model'],m:Machine){
  if(m.flow)return flowLabel(m.flow);
  switch(id){
    case 'walk':return deviceLabel[m.deviceAt]+' · '+m.deviceAt;
    case 'ownership':return 'Depths · '+m.locks.join(' / ');
    case 'strings':return m.units?m.units+' units held':'No allocation';
    case 'bounds':return (m.low?'5':'?')+' – '+(m.high?'7':'?')+(m.subscript<0?'':' · index '+m.subscript);
    case 'indicator':return m.progressMode==='Hidden'?'Hidden':m.progressMode+' · '+m.parts*25+'%';
    case 'lines':return wrapNames[m.wrapMode]+(m.measured?' · measured':'');
    case 'pipe':return m.pipe.length?m.pipe.join(' · '):'Empty pipe';
    case 'slots':return m.freed?'Released':m.slot?'Pointer '+(m.slot===1?'A':'B'):'NULL';
    case 'batches':return (3-m.row)+' left · '+m.held.join('').length+' held';
    case 'references':return Number(m.original)+m.views+' owed';
    case 'paint':return m.clip?'Painting':m.pending===3?'Both marked':m.pending?'Area '+(m.pending-1):'No update';
    case 'rate':return m.rate?m.rate+' events/s':m.sample+' of 3 samples';
    case 'cursor':return 'Offset '+m.offset;
    case 'events':return 'Manual '+mark(m.manual).toLowerCase()+' · Auto '+mark(m.automatic).toLowerCase();
    case 'semaphore':return m.permits+' of 3 free';
    case 'apartment':return (m.depth?m.mode:'Outside COM')+' · '+m.depth+' owed';
    case 'pen':return '('+m.pen.x+', '+m.pen.y+') · '+m.drawing.length+(m.drawing.length===1?' line':' lines');
    case 'records':return (records.length-m.queue)+' unread';
    case 'capture':return m.borrowed?m.borrowed+' frames held':(captureSizes.length-m.packet)+' packets queued';
    case 'printing':return m.job+' · '+m.printed.length+' closed';
    case 'heap':return m.blockA+m.blockB+' live bytes';
    case 'critical':return m.nesting?'Owned · depth '+m.nesting:'Unowned';
    case 'pages':return m.pages.filter(Boolean).length+' of 4 committed';
    case 'messages':return m.typed?'Text · '+m.typed:m.currentMessage!=='Empty'?m.currentMessage+' in MSG':m.posted==='Empty'?'Queue empty':m.posted+' queued';
  }
}
function Drawing({machine,fresh}:{machine:Machine;fresh:boolean}){
  const {drawing,pen}=machine;
  const segments=drawing.map(s=>[s.from.x,s.from.y,s.to.x,s.to.y]);
  const alt=drawing.length?'Segments from '+segments.map(([x,y,u,v])=>'('+x+', '+y+') to ('+u+', '+v+')').join(', '):'No segments';
  return <svg className="pen-plot" viewBox="0 0 292 164" role="img" aria-label={alt+'. Pen at '+pen.x+', '+pen.y+'.'}>
    <g fill="var(--muted)" fontSize="10" fontFamily="var(--mono)">
      {ticks.map(t=><g key={t}>
        <path d={'M'+(83+16*t)+' 24v128M83 '+(24+16*t)+'h128'} stroke="var(--border)" fill="none"/>
        <text x={83+16*t} y="15" textAnchor="middle">{t}</text>
        <text x="73" y={28+16*t} textAnchor="end">{t}</text>
      </g>)}
      <text x="236" y="20">x →</text><text x="30" y="42">y ↓</text>
    </g>
    {drawing.map(({from,to},i)=><line key={[i,from.x,from.y,to.x,to.y].join('-')} x1={83+16*from.x} y1={24+16*from.y}
      x2={83+16*to.x} y2={24+16*to.y} strokeWidth="3" pathLength="1"
      className={fresh&&i===drawing.length-1?'pen-new':''} stroke={fresh&&i===drawing.length-1?'var(--complete)':'var(--link)'}/>)}
    <circle cx={83+16*pen.x} cy={24+16*pen.y} r="4.5" fill="var(--warning)" stroke="var(--canvas)" strokeWidth="2"/>
  </svg>;
}

function Picture({id,m,frame}:{id:Program['model'];m:Machine;frame:ProgramFrame|undefined}){
  if(m.flow)return <FlowBoard state={m.flow}/>;
  const before=frame?.before??m;
  switch(id){
    case 'walk':return <WalkBoard m={m} frame={frame}/>;
    case 'ownership':return <MutexBoard m={m} frame={frame}/>;
    case 'bounds':return <BoundsBoard m={m} frame={frame}/>;
    case 'strings':return <BstrBoard m={m} frame={frame}/>;
    case 'indicator':return <IndicatorBoard m={m} frame={frame}/>;
    case 'lines':return <LinesBoard m={m} frame={frame}/>;
    case 'pipe':return <PipeBoard m={m} before={before} frame={frame}/>;
    case 'slots':return <SlotBoard m={m} before={before} frame={frame}/>;
    case 'batches':return <BatchBoard m={m} before={before} frame={frame}/>;
    case 'references':return <OwnershipBoard m={m} before={before} frame={frame}/>;
    case 'paint':return <PaintBoard m={m} before={before} frame={frame}/>;
    case 'rate':return <RateBoard m={m} before={before} frame={frame}/>;
    case 'cursor':return <div className="file-tape">
      <div>{offsets.map(position=><div key={position}
        data-lit={frame?.step.op==='read'&&position>=before.offset&&position<m.offset} data-cursor={position===m.offset}>
        <small>{position}</small><b>{cardText[position]??'∎'}</b>{position===m.offset&&<Icon name="up" size={16}/>}
      </div>)}</div><small>{m.offset===12?'Cursor at end of file':'Next byte · '+cardText[m.offset]} · Last read · {m.bytes||'empty'}</small>
    </div>;
    case 'events':return <div className="program-tiles">{(['manual','automatic'] as const).map(mode=>
      <div key={mode} data-lit={m[mode]} data-change={before[mode]!==m[mode]}>
        <small>{mode==='manual'?'Manual reset':'Auto reset'}</small>
        <i className="signal-light"/><b>{mark(m[mode])}</b>
      </div>)}</div>;
    case 'semaphore':return <div className="program-tiles">{[0,1,2].map(i=>
      <div key={i} data-lit={i<m.permits} data-change={(i<before.permits)!==(i<m.permits)}>
        <small>Permit {i+1}</small><Icon name={i<m.permits?'check':'user'}/><b>{i<m.permits?'Free':'In use'}</b>
      </div>)}</div>;
    case 'apartment':return <div className="balance-stack">
      <div><small>Current model</small><b>{m.mode}</b></div>
      <div><small>Cleanups owed · {m.depth}</small>
        <div>{depths.map(i=><i key={i} data-lit={i<m.depth} data-change={(i<before.depth)!==(i<m.depth)}/>)}</div>
      </div>
    </div>;
    case 'pen':return <Drawing machine={m} fresh={frame?.step.op==='line'}/>;
    case 'capture':return <div className="program-tiles">{captureSizes.map((size,i)=>{
      const held=i===m.packet&&m.borrowed>0;
      return <div key={size} data-lit={held} data-change={before.packet===i&&(before.packet!==m.packet||before.borrowed!==m.borrowed)}>
        <small>Packet {i+1} · {size} frames</small>
        <div className="program-samples">{ticks.slice(0,size).map(index=><i key={index} data-lit={i>=m.packet}/>)}</div>
        <b>{i<m.packet?'Consumed':held?'Borrowed':i===m.packet?'Next':'Waiting'}</b>
      </div>;
    })}</div>;
    case 'printing':return <div className="program-tiles sheet-list">
      {!m.printed.length&&m.sheet==='Closed'&&<div><small>{m.job}</small><b>No pages yet</b></div>}
      {m.printed.map((word,i)=><div key={depths[i]} data-lit={true} data-change={i>=before.printed.length}>
        <small>Page {i+1} · Closed</small><b>{word}</b>
      </div>)}
      {m.sheet!=='Closed'&&<div data-change={true}><small>Page {m.printed.length+1} · Open</small><b>{m.sheet}</b></div>}
    </div>;
    case 'critical':return <div className="balance-stack">
      <div><small>Owner</small><b>{m.nesting?'This thread':'None'}</b></div>
      <div><small>Leaves owed · {m.nesting}</small>
        <div>{depths.map(i=><i key={i} data-lit={i<m.nesting} data-change={(i<before.nesting)!==(i<m.nesting)}/>)}</div>
      </div>
    </div>;
    case 'heap':return <div className="program-tiles">{(['blockA','blockB'] as const).map((block,i)=>
      <div key={block} data-lit={m[block]>0} data-change={before[block]!==m[block]||frame?.step.op===(i?'sizeB':'sizeA')}>
        <small>Slot {i?'B':'A'}</small><div className="program-bytes">
          {depths.slice(0,12).map(at=><i key={at} data-lit={at<m[block]}/>)}
        </div>
        <b>{m[block]?m[block]+' bytes':'Empty'}</b>
      </div>
    )}</div>;
    case 'pages':return <div className="program-tiles program-pages">{pageLabels.map((page,i)=>{
      const inside=i>=m.fromPage&&i<m.fromPage+m.span;
      return <div key={page} data-lit={m.pages[i]} data-change={inside||before.pages[i]!==m.pages[i]}>
        <small>Page {page}</small>
        <b>{m.pages[i]?'Committed':'Reserved'}</b>
        <small>{inside?'In span':'4096 B'}</small>
      </div>;
    })}</div>;
    case 'messages':return <div className="program-tiles key-queue">
      <div data-lit={m.posted!=='Empty'} data-change={m.posted!==before.posted}><small>Queue</small><b>{m.posted}</b></div>
      <div data-lit={m.currentMessage!=='Empty'} data-change={m.currentMessage!==before.currentMessage}><small>MSG</small><b>{m.currentMessage}</b></div>
      <div data-lit={!!m.typed} data-change={m.typed!==before.typed}><small>Text</small><b>{m.typed||'Empty'}</b></div>
    </div>;
    case 'records':return <div className="program-tiles">{records.map((name,i)=>{
      const returned=(frame?.step.op==='peek'||frame?.step.op==='pop')&&frame.kind!=='stopped'&&i>=before.queue&&i<before.queue+m.batch.length;
      return <div key={name} data-lit={i>=m.queue} data-change={returned}>
        <small>{i<m.queue?'Read':returned?'Peeked':i===m.queue?'Head':'Queued'}</small>
        <Icon name={i<m.queue?'check':'terminal'}/><b>{name}</b>
      </div>;
    })}</div>;
  }
}
export function ProgramScene({id,initial,frame}:{id:Program['model'];initial:Machine;frame:ProgramFrame|undefined}){
  const after=frame?.after??initial;
  return <div className="program-scene">
    <div className="program-picture"><Picture id={id} m={after} frame={frame}/></div>
    <div className="program-diff">
      {frame&&<><div><small>Before</small>{stateLabel(id,frame.before)}</div><Icon name="next" size={16}/></>}
      <div><small>{frame?'After':'Starting state'}</small>{stateLabel(id,after)}</div>
    </div>
  </div>;
}
