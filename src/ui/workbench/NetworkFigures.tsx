import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { addressParts, hexByte, links, networkResult, splitWord, streams, urlFields, versionWords } from '../../domain/network-model.ts';
import '../styles/network-figures.css';

type Picture=Drawing<'networking'>;
type Choice={chosen:Picture['chosen']};
function Version({chosen}:Choice){
  const word=splitWord(versionWords[chosen]);
  const [count,set]=useState(1);
  return <>
    <div className="net-word">
      <b>{word.hex}</b><span>High · minor <b>{word.hi}</b></span><span>Low · major <b>{word.lo}</b></span>
    </div>
    <div className="net-versions">
      {versionWords.map((value,index)=><div data-selected={index===chosen} key={value}>
        <b>{splitWord(value).version}</b>
        <small>{index===chosen?'Selected':index===2?'Maximum':'Available'}</small>
      </div>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{count?'Cleanup calls due · '+count:'All calls balanced'}</b>
      <span>{count?'One cleanup for each successful startup.':'The last cleanup releases Winsock resources.'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" onClick={()=>set(count+1)} disabled={count===4}>Start again</button>
      <button type="button" onClick={()=>set(count-1)} disabled={!count}>Clean up</button>
    </div>
    <small>Practice up to four starts in one process. The code balances its one successful call.</small>
  </>;
}
export function PortFigure({value}:{value:number}){
  const [hex,change]=useState(true);
  const [part,set]=useState(1);
  const {host,network,lo,hi}=splitWord(value);
  const byte=(n:number)=>hex?hexByte(n):n;
  function row(items:number[],reverse:boolean){
    return <div className="net-bytes">
      {items.map((b,i)=>{
        const order=reverse?1-i:i;
        const label=order?'High':'Low';
        return <button type="button" key={label} data-high={order===1} aria-pressed={part===order}
          aria-label={(reverse?'Network ':'Host ')+label.toLowerCase()+' byte'} onClick={()=>set(order)}>
          {label}<b>{byte(b)}</b>
        </button>;
      })}
    </div>;
  }
  return <div className="net-figure">
    <div className="figure-choices">
      <button type="button" aria-pressed={hex} onClick={()=>change(true)}>Hex</button>
      <button type="button" aria-pressed={!hex} onClick={()=>change(false)}>Decimal</button>
    </div>
    <small>Host order · little-endian</small>
    <div className="net-exchange">
      {row(host,false)}
      <svg viewBox="0 0 200 25" preserveAspectRatio="none" aria-hidden="true" key={value}>
        {[0,1].map(n=><path key={n} d={n?'M150 0 C150 14 50 11 50 25':'M50 0 C50 14 150 11 150 25'} data-active={part===n} data-high={n===1}/>)}
      </svg>
      {row(network,true)}
    </div>
    <small>Network order · big-endian</small>
    <div className="chip-readout" role="status"><b>{hi} × 256 + {lo} = {value}</b>
      <span>{part?'High byte · '+hi+' × 256 = '+hi*256:'Low byte · remainder '+lo}</span></div>
  </div>;
}

function Format({chosen}:Choice){
  const {bytes,v6,text,groups}=addressParts(chosen);
  const [index,set]=useState(0);
  const group=groups[index];
  const compressed=v6&&index>=2&&index<=6;
  const width=v6?2:1;
  const source=bytes.slice(index*width,(index+1)*width);
  return <>
    <b>{v6?'AF_INET6':'AF_INET'} · {bytes.length} bytes</b>
    <div className="net-groups">
      {groups.map((word,i)=><button type="button" key={String(i)+word} aria-label={'Group '+(i+1)}
        aria-pressed={i===index} onClick={()=>set(i)}>{word}</button>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{source.map(hexByte).join(' ')} → {group}</b>
      <span>{compressed?'This zero group belongs to the :: abbreviation.':v6?'Two bytes form one hexadecimal group.':'One octet becomes a decimal number.'}</span>
    </div>
    <div className="net-text"><b>{text}</b><i>NUL</i></div>
    <small>{text.length} printed + 1 terminator · {45-text.length} of 46 slots unused</small>
  </>;
}
function Receive({chosen}:Choice){
  const [stage,show]=useState(0);
  const sample=streams[chosen];
  return <>
    <div className="figure-choices">
      {['Before','Receive','Interpret'].map((step,i)=><button type="button" key={step}
        aria-pressed={i===stage} onClick={()=>show(i)}>{step}</button>)}
    </div>
    <span>{sample.open?'Stream open':'Peer finished'} · {stage===0?sample.bytes.length:0} bytes waiting</span>
    <div className="net-buffer" key={stage}>
      {[0,1,2,3].map(i=><div data-full={stage>0&&i<sample.bytes.length} key={i}>
        <small>+{i}</small><b>{stage&&sample.bytes[i]?sample.bytes[i]:'–'}</b>
      </div>)}
    </div>
    <div role="status" className="chip-readout">
      <b>{stage?'recv → '+sample.status:'Four slots available'}</b>
      <span>{stage===0?'No call yet.':stage===1?'Use the return value to decide what comes next.':sample.next}</span>
    </div>
    <small>A dash marks a slot outside the result. Its previous contents may still be there.</small>
  </>;
}
function Parts({chosen}:Choice){
  const [separate,set]=useState(true);
  const entry=links[chosen];
  const fields=urlFields(chosen,separate);
  return <>
    <code className="net-url">{entry.scheme}://<b>{entry.host}</b>:{entry.port}<em>{entry.path}</em><i data-extra={separate}>{entry.query}</i></code>
    <div className="figure-choices">
      <button type="button" aria-pressed={separate} onClick={()=>set(true)}>Request extra</button>
      <button type="button" aria-pressed={!separate} onClick={()=>set(false)}>Skip extra</button>
    </div>
    <dl className="net-fields" aria-live="polite">
      <dt>Scheme</dt><dd>{fields.scheme}</dd>
      <dt>Host</dt><dd><b>{fields.host}</b></dd>
      <dt>Port</dt><dd>{fields.port}</dd>
      <dt>Path</dt><dd><em>{fields.path}</em> · {fields.path.length} chars</dd>
      <dt>Extra</dt><dd><i data-extra={separate}>{fields.extra===null?'Omitted':fields.extra||'Empty'}</i></dd>
    </dl>
    <small>The sample code requests separate extra information. Compare the path when the caller omits that field.</small>
  </>;
}
export function NetworkFigure({picture}:{picture:Picture}){
  const {chosen,scene}=picture;
  return <div className="net-figure">
    <span className="sr">{networkResult(picture)}</span>
    {scene==='startup'?<Version chosen={chosen}/>:scene==='format'?<Format chosen={chosen}/>:
      scene==='receive'?<Receive chosen={chosen}/>:<Parts chosen={chosen}/>}
  </div>;
}
