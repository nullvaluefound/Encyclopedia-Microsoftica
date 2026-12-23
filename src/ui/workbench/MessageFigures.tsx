import { useState } from 'react';
import { contracts, copyDecision, endpoints, mailbox, mailStats, messages, pipeReads, readSizes } from '../../domain/message-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';
import '../styles/message-figures.css';

type Picture=Drawing<'communication'>;
type Choice={chosen:Picture['chosen']};

function Pipe({chosen}:Choice){
  const [stream,setStream]=useState(false);
  const [step,select]=useState(0);
  const size=readSizes[chosen];
  const reads=pipeReads(size,stream);
  const active=reads[step];
  if(!active)return null;
  const {start,text,partial,waiting}=active;
  return <>
    <div className="figure-choices">
      {[false,true].map(value=><button type="button" key={String(value)} aria-pressed={value===stream}
        onClick={()=>{setStream(value);select(0);}}>{value?'Byte comparison':'Message read'}</button>)}
    </div>
    <div className="comm-pipe" data-stream={stream}>
      {[...messages.join('')].map((letter,i)=>
        <b key={String(i)+letter} data-state={i<start?'past':i<start+text.length?'now':'waiting'}>{letter}<small>{i+1}</small></b>)}
    </div>
    <small>Two writes · HELLO and OK · {stream?'Boundaries ignored':'First boundary after O in HELLO'}</small>
    <div className="comm-output" key={start+'-'+stream}>
      {Array.from({length:size},(_,i)=><span key={'byte'+String(i)} data-has={i<text.length}>{text[i]??'–'}</span>)}
    </div>
    <div role="status" className="chip-readout">
      <b>Read {step+1} · {text} · {partial?'ERROR_MORE_DATA':'Success'}</b>
      <span>{waiting.length?'Waiting · '+waiting.join(' then '):'No bytes waiting'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" disabled={!step} onClick={()=>select(0)}><Icon name="reset" size={14}/>First read</button>
      <button type="button" disabled={step+1>=reads.length} onClick={()=>select(step+1)}>Read again<Icon name="next" size={14}/></button>
    </div>
    <small>The code models the first message read. Compare byte reads with all seven bytes ready and no other readers.</small>
  </>;
}

function Mail({chosen}:Choice){
  const [read,take]=useState(0);
  const pending=mailbox[chosen].slice(read);
  const {output,size}=mailStats(pending);
  return <>
    <b>Next note first</b>
    <div className="comm-mail"><Icon name="folder" size={21}/>
      {pending.length?pending.map((bytes,i)=><div key={String(bytes)} data-first={!i}>
        {bytes} B<div>{Array.from({length:bytes},(_,j)=><i key={'mail'+String(j)}/>)}</div>
      </div>):<small>Empty box</small>}
    </div>
    <div role="status" className="chip-readout"><b>{output}</b>
      <span>{size?'Buffer needed · '+size+' bytes':'No message to read'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" disabled={size===undefined} onClick={()=>take(read+1)}>Read one note</button>
      <button type="button" disabled={!read} onClick={()=>take(0)}>Restore box</button>
    </div>
    <small>The example queries the original box. Reading one note here removes it and shows a fresh query.</small>
  </>;
}

function Copy({chosen}:Choice){
  const [expired,release]=useState(false);
  const {accepted,tag,size}=copyDecision(chosen);
  return <>
    <div className="comm-accept">
      <div>Tag <b>{tag}</b><Icon name={tag===7?'check':'close'} size={16}/></div>
      <div>Count <b>{size} B</b><Icon name={size===6?'check':'close'} size={16}/></div>
    </div>
    <div className="comm-copies">
      {['Borrowed','Kept copy'].map((label,row)=>{
        const count=row?(accepted?size:0):(expired?0:size);
        return <div key={label}><span>{label}</span>
          <div className="comm-output">
            {['4A','B1','DA','F2','C6','35'].map((code,i)=><span key={code} data-has={i<count}>{i<count?code:'–'}</span>)}
          </div>
        </div>;
      })}
    </div>
    <div className="figure-choices">
      <button type="button" aria-pressed={!expired} onClick={()=>release(false)}>In handler</button>
      <button type="button" aria-pressed={expired} onClick={()=>release(true)}>After return</button>
    </div>
    <div className="chip-readout" role="status"><b>{expired?'View expired':'Read-only view'} · {accepted?'6 bytes kept':'No copy'}</b></div>
    <small>The colors above mark example bytes. The owned copy is made before return only when tag and count both match.</small>
  </>;
}

function Contract({chosen}:Choice){
  const [other,compare]=useState<Picture['chosen']>(chosen===0?1:0);
  const selected=contracts[chosen];
  const candidate=contracts[other];
  const columns=['UUID','Major','Minor'] as const;
  const changed=columns.filter((_,i)=>selected[i]!==candidate[i]);
  return <>
    <div className="comm-contract">
      <span/><b>UUID</b><b>Major</b><b>Minor</b>
      <small>Selected</small>{columns.map((name,i)=><span key={'selected'+name}>{selected[i]}</span>)}
      <small>Compare</small>{columns.map((name,i)=><span key={'other'+name} data-diff={selected[i]!==candidate[i]}>{candidate[i]}</span>)}
    </div>
    <div className="figure-choices">
      {([0,1,2] as const).map(i=><button key={i} type="button" aria-pressed={i===other} onClick={()=>compare(i)}>
        {contracts[i][0]} {contracts[i][1]}.{contracts[i][2]}</button>)}
    </div>
    <div role="status" className="chip-readout"><b>{changed.length?'Changed · '+changed.join(', '):'Same interface ID'}</b></div>
    <small>Palette and Layout are aliases for two example UUIDs. Compare these fields independently of any endpoint.</small>
  </>;
}

function Address({chosen}:Choice){
  const [field,choose]=useState(2);
  const [released,release]=useState(false);
  const details=['Protocol · Local communication on one computer.','Address · Empty here. The local computer is implied.',
    'Endpoint · The name describes an intended destination. No call is made.'];
  return <>
    <b>{released?'Display copy':'Allocated string'}</b>
    <div className="comm-address">
      <code><span data-active={!field}>ncalrpc</span>:<span data-active={field===1}>{field===1?'∅':''}</span>[<span data-active={field===2}>{chosen===2?'':endpoints[chosen]}</span>]</code>
    </div>
    <div className="figure-choices">
      {['Protocol','Address','Endpoint'].map((name,i)=>
        <button key={name} type="button" onClick={()=>choose(i)} aria-pressed={field===i}>{name}</button>)}
    </div>
    <div className="chip-readout" role="status"><b>{details[field]}</b>
      <span>{released?'Runtime string released · display copy kept':'Runtime string still allocated'}</span>
    </div>
    <button type="button" onClick={()=>release(!released)}>{released?'Compose again':'Release RPC string'}</button>
    <small>The ∅ symbol marks an omitted field in this diagram. The string contains no such character.</small>
  </>;
}

const figures={pipe:Pipe,mail:Mail,copy:Copy,identity:Contract,address:Address};
export function MessageFigure({picture:{scene,chosen}}:{picture:Picture}){
  const Component=figures[scene];
  return <div className="comm-figure" key={scene+chosen}><Component chosen={chosen}/></div>;
}
