import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { httpbodyResult, available, capacities, cursors, occurrence, outputLength, readBody, replies, stages, title, value } from '../../domain/httpbody-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/httpbody-figures.css';

type Picture=Drawing<'httpbody'>;
type Chosen={chosen:0|1|2};
function Receive({chosen}:Chosen){
  const [step,set]=useState(2);
  const status=replies[chosen];
  const texts=['The synchronous send finished. The client can begin receipt.','The receive call succeeded. The client can now inspect the status and headers.','The viewer has queried the status. It can choose the next action.'] as const;
  return <>
    <div className="wb-sequence">
      {['Request sent','Response received','Status inspected'].map((name,index)=>
        <div key={name} data-on={step===index}>
          <span>{index+1}</span><b>{name}</b>
          <span>{index>step?'—':index===2?status.slice(0,3):index===1?'TRUE':'Done'}</span>
        </div>)}
    </div>
    <ExploreOptions title="Observe the client after" labels={['Send','Receive','Query']} active={step} choose={set}/>
    <Readout label={step===2?status:step===1?'TRUE · status still unknown':'Awaiting reply'}>{texts[step]}</Readout>
  </>;
}
function Capacity({chosen}:Chosen){
  const [bytes,set]=useState<number>(capacities[chosen]);
  const slots=bytes/2;
  const request=[...value,'NUL','·'].map((ch,i)=>({ch,i,byte:i*2}));
  return <>
    <div className="wb-text">
      {request.map(({ch,i,byte})=>
        <span key={byte} data-use={i>=slots?i<11?'short':'off':i<11?'payload':'spare'}>
          <strong>{ch}</strong><small>{byte}–{byte+1}</small>
        </span>)}
    </div>
    <label>Capacity · {bytes} bytes
      <input type="range" min="16" max="24" step="2" value={bytes} onChange={e=>set(+e.currentTarget.value)}/>
    </label>
    <Readout label={outputLength(bytes)}>
      {slots<11?'The diagram shows the space required. The advertised capacity stops before the full string fits, so the call cannot supply a usable value.':'The length excludes the final NUL slot. Each slot here is two bytes wide.'}
    </Readout>
  </>;
}
function Repeat({chosen}:Chosen){
  const [index,set]=useState<number>(chosen);
  return <>
    <div className="wb-sequence">
      {[...stages,'End'].map((stage,i)=>
        <div key={stage} data-on={index===i}>
          <span>{i}</span><span>{i===2?'No match':'X-Stage'}</span><b>{stage}</b>
        </div>)}
    </div>
    <div className="wb-actions">
      <button type="button" onClick={()=>set(0)} disabled={index===0}>Start over</button>
      <button type="button" onClick={()=>set(index+1)} disabled={index===2}>Next occurrence</button>
    </div>
    <Readout label={occurrence(index)}>
      {index===2?'The sample has checked the missing-header error. No further value was returned.':'The caller can restore the full byte capacity and reuse the updated position to try the next match.'}
    </Readout>
  </>;
}
function BodySlots({cursor,length}:{cursor:number;length:number}){
  return <div className="wb-body">{Array.from(title,(letter,i)=>({letter,i})).map(({letter,i})=>
    <span key={i} data-use={i<cursor?'consumed':i<cursor+length?'payload':'off'}>
      <strong>{letter}</strong><small>{i}</small>
    </span>)}</div>;
}
function Ready({chosen}:Chosen){
  const [split,set]=useState(3);
  const [batch,change]=useState<number>(chosen);
  const {ready,unread,consumed}=available(batch,split);
  return <>
    <BodySlots cursor={consumed} length={ready}/>
    <label>First batch · {split} of 8 bytes
      <input type="range" min="1" max="7" value={split} onChange={e=>set(+e.currentTarget.value)}/>
    </label>
    <ExploreOptions title="Observe after consuming" labels={['Nothing','First batch','Both batches']} active={batch} choose={change}/>
    <Readout label={ready+' available · '+unread+' unread'}>
      {consumed+' consumed · '+(unread-ready)+' still to arrive. The query observes these counts without moving the cursor.'}
    </Readout>
  </>;
}
function Reading({chosen}:Chosen){
  const [size,setSize]=useState(5);
  const [cursor,set]=useState<number>(cursors[chosen]);
  const {chunk,next,done,message}=readBody(cursor,size);
  return <>
    <BodySlots cursor={cursor} length={chunk.length}/>
    <div className="wb-copy">↓ <span>{chunk.length} new {chunk.length===1?'byte':'bytes'} in the buffer</span></div>
    <div className="wb-buffer">
      {Array.from({length:size},(_,byte)=>byte).map(i=><span key={i} data-use={i<chunk.length?'payload':'off'}>
        <strong>{chunk[i]??'·'}</strong></span>)}
    </div>
    <label>Request size · {size} {size===1?'byte':'bytes'}
      <input type="range" min="1" max="8" value={size} onChange={e=>{setSize(+e.currentTarget.value);set(0)}}/>
    </label>
    <div className="wb-actions">
      <button type="button" onClick={()=>set(0)} disabled={!cursor}>Restart reads</button>
      <button type="button" onClick={()=>set(next)} disabled={done}>Next read</button>
    </div>
    <Readout label={message}>
      {done?'The synchronous read succeeded with a count of zero. The loop can finish.':next+' of 8 consumed. Dots mark slots without new data. Another read checks for more.'}
    </Readout>
  </>;
}

export function HttpBodyFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'receive':return <Receive chosen={chosen}/>;
      case 'capacity':return <Capacity chosen={chosen}/>;
      case 'repeat':return <Repeat chosen={chosen}/>;
      case 'ready':return <Ready chosen={chosen}/>;
      case 'reading':return <Reading chosen={chosen}/>;
    }
  }
  return <Probe summary={httpbodyResult(picture)??''}>{panel()}</Probe>;
}
