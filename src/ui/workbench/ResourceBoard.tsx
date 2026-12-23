import {pageState,sampleWord,type ResourceState} from '../../domain/simulation/resources.ts';
import '../styles/resource-board.css';

const bytes=Array.from(sampleWord,(letter,offset)=>({letter,offset,key:'byte-'+offset}));
function Bytes({start,end,consumed,mark}:{start:number;end:number;consumed:number;mark:string}){
  return <div className="resource-bytes" aria-hidden="true">
    {bytes.map(({letter,offset:index,key})=>
      <span key={key} data-lit={index>=start&&index<end} data-used={index<consumed}>
        <b>{letter}</b><small>{index>=start&&index<end?mark:index<consumed?'✓':index}</small>
      </span>
    )}
  </div>;
}

export function ResourceBoard({state:s}:{state:ResourceState}){
  switch(s.id){
    case 'sharedRead':return <>
      <div className="resource-pair">
        <div><small>Viewer handle</small><b>Open · shares read</b></div>
        <div data-lit={s.phase==='Open'} data-alert={s.phase==='Conflict'}>
          <small>Your handle</small><b>{s.phase==='Conflict'?'Sharing conflict':s.phase==='New'?'None':s.phase}</b>
        </div>
      </div>
      <Bytes start={s.offset-s.chunk.length} end={s.offset} consumed={s.offset} mark="read"/>
      <small>File · {sampleWord} · {s.phase==='Open'?'Offset '+s.offset:'No active position'} · {s.eof?'End confirmed':'Last read · '+(s.chunk||'—')}</small>
    </>;
    case 'reservation':return <>
      <div className="resource-row"><b>Private address space</b><span>{s.committed.filter(Boolean).length*4} KiB committed</span></div>
      <div className="resource-pair">
        {[0,1].map(i=><div key={i} data-lit={!!s.committed[i]} data-region={s.page>=0&&s.page<=i&&i<s.page+s.span}>
          <small>Page {i} · {i*4}–{(i+1)*4} KiB</small>
          <b>{pageState(s,i)}</b>
          <span>{s.page===i?'Query start':s.page>=0&&i===1&&s.span===2?'In region':s.committed.length?'Held':'Available'}</span>
        </div>)}
      </div>
      <small>{s.span?'RegionSize from page '+s.page+' · '+(4*s.span)+' KiB':
        s.phase==='Reserved'?'One 8 KiB reservation · use VirtualQuery to inspect it':'No pages held'}</small>
    </>;
    case 'settingRead':return <>
      <div className="resource-row"><b>FontScale · DWORD</b><span>Key · {s.phase}</span></div>
      <div className="resource-capacity" aria-hidden="true">{[1,2,3,4].map(n=><b key={n}
        data-lit={n<=s.capacity} data-alert={!!s.capacity&&n>s.capacity}>{n<=s.capacity?'✓':'·'} {n}</b>)}</div>
      <div className="resource-pair">
        <div><small>{s.capacity?'Last capacity':'Size query'}</small><b>{s.capacity?s.capacity+' of 4 B':s.size?'4 B needed':'—'}</b></div>
        <div data-alert={s.data==='Undefined'} data-lit={s.data==='125'}><small>Destination</small><b>{s.data==='125'?'125%':s.data}</b></div>
      </div>
      {s.capacity>0&&s.capacity<4&&<small>Size returned · {s.size} B · Retry before using the value.</small>}
    </>;
    case 'streamEnd':{
      const n=s.received.length;
      const from=s.peek?n:n-s.chunk.length;
      const available=s.phase==='Closed'?'Closed':sampleWord.slice(n)||'Empty';
      return <>
        <div className="resource-row"><b>TCP · {s.phase}</b><span>Queue · {available}</span></div>
        <Bytes start={from} end={from+s.chunk.length} consumed={n} mark={s.peek?'peek':'read'}/>
        <div className="resource-pair">
          <div data-lit={!!s.chunk}><small>{s.peek?'Last peek':'Last receive'}</small><b>{s.chunk||(s.received.length===sampleWord.length?'0 B':'—')}</b></div>
          <div><small>Consumed</small><b>{s.received||'None'}</b></div>
        </div>
      </>;
    }
  }
}
