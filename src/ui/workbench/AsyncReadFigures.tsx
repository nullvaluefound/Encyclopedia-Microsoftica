import {useState} from 'react';
import {asyncreadResult,batch,limits,packets,races,reads} from '../../domain/asyncread-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/asyncread-figures.css';

type Picture=Drawing<'asyncread'>;

const fileBytes=Array.from({length:32},(_,i)=>i);

export function FileRange({size,start}:{size:number;start:number}){
  const [phase,set]=useState(1);
  const end=Math.min(32,start+size);
  const count=end-start;
  const label=count?count+' of '+size+' B':'ERROR_HANDLE_EOF';
  return <div className="asyncread-figure">
    <Probe summary={label}>
      <b>32-byte file · offset {start}</b>
      <div className="io-bytes" aria-hidden="true">{fileBytes.map(byte=>
        <span key={byte} data-before={byte<start} data-on={byte>=start&&byte<(phase?end:32)}>{byte}</span>)}</div>
      <ExploreOptions title="Compare the ranges" labels={['Available','Delivered']} active={phase} choose={set}/>
      <Readout label={phase?label:(32-start)+' B available'}>
        {!count?'Offset 32 is just beyond the final byte. This read reports end of file immediately.':
          phase?'After the pending read completes, data spans offsets '+start+' through '+(end-1)+'.':
          'Offsets '+start+' through 31 remain. The starting byte is counted.'}
      </Readout>
    </Probe>
  </div>;
}

export function ReadWait({wait}:{wait:number}){
  const [at,set]=useState(1);
  const observed=Math.min(18,wait);
  const now=at===0?0:at===1?observed:18;
  const when=now===18?'Complete':wait===0?'Immediate check':'Outstanding';
  const reason=wait===0?'ERROR_IO_INCOMPLETE':wait<18?'WAIT_TIMEOUT':'8 B returned';
  return <div className="asyncread-figure">
    <Probe summary={reason}>
      <div className="io-span">
        <div className="bar"><small>0 ms</small><b>{now} ms</b><small>60 ms</small></div>
        <svg viewBox="0 0 320 46" preserveAspectRatio="none" aria-hidden="true">
          <path d="M10 25H310 M10 21V29 M310 21V29"/>
          <rect x="10" y="20" width={5*now} height="10" rx="2"/>
          <line x1="100" y1="3" x2="100" y2="18"/>
          <line x1={10+5*wait} y1="32" x2={10+5*wait} y2="45"/>
          <circle cx={10+5*now} cy="25" r="5" fill="var(--focus)"/>
        </svg>
        <small>Above · read at 18 ms</small>
        <small>Below · interval {wait} ms</small>
      </div>
      <ExploreOptions title="Point in time" labels={['Start','Return','Finish']} active={at} choose={set}/>
      <Readout label={at===1?reason:when}>
        {at===0?'The read is pending when the viewer asks for its result.':
          at===1?'The caller waited '+observed+' ms. The read is '+(now===18?'complete.':'still running.'):
          wait<18?'The read finishes '+(18-wait)+' ms after the query returned. A later check can collect the data.':
          'The result is available when the query returns. The caller can use eight bytes.'}
      </Readout>
    </Probe>
  </div>;
}

function Poll({chosen}:Picture){
  const [phase,set]=useState(1);
  const {key,count,status}=reads[chosen];
  const complete=!!phase&&chosen!==0;
  return <>
    <div className="figure-pair">
      <div data-active={complete}><b>Event {key}</b><span>{complete?'Signaled':'Waiting'}</span></div>
      <div data-active={!complete}><b>Buffer</b><span>{complete?'Finished':'In use'}</span></div>
    </div>
    <ExploreOptions title="Inspect a request" labels={['At issue','At poll']} active={phase} choose={set}/>
    <Readout label={phase?status:'ERROR_IO_PENDING'}>
      {!phase?'All three records started with a pending indication.':count!==null?'Successful read · '+count+' B.':
        complete?'The cancellation has finished. This event can signal a failed operation.':
        'The poll is over. The read still needs the record and buffer.'}
    </Readout>
  </>;
}

function Cancellation({chosen}:Picture){
  const [phase,set]=useState(2);
  const {matched,aborted}=races[chosen];
  const finished=!matched||phase===2;
  return <>
    <div className="figure-pair">
      <div data-active={phase===1}><b>CancelIoEx</b><span>{!phase?'Not called':matched?'Accepted':'No match'}</span></div>
      <div data-active={finished}><b>Read</b><span>{!finished?'Pending':aborted?'Canceled':'8 B'}</span></div>
    </div>
    <ExploreOptions title="Inspect the race" labels={['Before','Request','Result']} active={phase} choose={set}/>
    <Readout label={!finished?'Storage in use':phase===2?'Completion checked':'Read already finished'}>
      {phase===0?'The viewer no longer needs this preview.':phase===1?matched?
        'TRUE · The request is accepted. The sample retains its storage while waiting for completion.':
        'ERROR_NOT_FOUND · This operation has already finished.':
        aborted?'ERROR_OPERATION_ABORTED · The operation finished by cancellation.':
        'The original read supplied eight bytes. Its successful completion is separate from the cancellation call.'}
    </Readout>
  </>;
}

function Batch({chosen}:Picture){
  const [index,inspect]=useState(0);
  const {length,good}=batch(limits[chosen]);
  const target=packets[index]??packets[0];
  return <>
    <b>Removed {length} · successful reads {good}</b>
    <div className="io-packets">{packets.map((p,i)=><button key={p.name} type="button"
      aria-label={'Inspect packet '+p.name} aria-pressed={index===i} data-removed={i<length} onClick={()=>inspect(i)}>
      <b>{p.name}</b><small>Key {p.key}</small><span>{i<length?'Returned':'Queued'}</span>
    </button>)}</div>
    <Readout label={'Packet '+target.name+' · key '+target.key}>
      {index>=length?'The packet remains on the port. It is outside the array returned to the viewer.':
        target.count===null?'The read was canceled. The entry was retrieved successfully and adds no bytes.':
          'This read succeeded and supplied '+target.count+' bytes.'}
    </Readout>
  </>;
}

export function AsyncReadFigure({picture}:{picture:Picture}){
  const Scene={poll:Poll,cancel:Cancellation,batch:Batch}[picture.scene];
  return <div className="asyncread-figure"><Probe summary={asyncreadResult(picture)}>
    <Scene {...picture}/>
  </Probe></div>;
}
