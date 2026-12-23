import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { journalResult, eventFields, eventData, batchSizes, batchState, events, messages, publisherValues, channelValues } from '../../domain/journal-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/journal-figures.css';

type Picture=Drawing<'journal'>;
type Chosen={chosen:0|1|2};

function Variant({chosen,publisher=false}:Chosen&{publisher?:boolean}){
  const [at,set]=useState<number>(chosen);
  const fields=publisher?publisherValues:channelValues;
  const row=fields[at]??fields[chosen];
  return <>
    <ExploreOptions title={publisher?'Select publisher metadata':'Select a channel property'}
      labels={fields.map(r=>r.field)} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active><small>Type tag</small><b>{row.type}</b></div>
      <div data-active><small>Decoded value</small><b>{row.value}</b></div>
    </div>
    <Readout label={row.field+' · query succeeded'}>
      {publisher?['General resources are stored in this file.','The message file holds display strings.','A resource ID still needs formatting to become text.'][at]:
        ['Success and enabled state are separate Booleans.','The number selects a channel type. The reader shows its label.','The publisher name omits the channel suffix.'][at]}
    </Readout>
  </>;
}

function Batches({chosen}:Chosen){
  const limit=batchSizes[chosen];
  const last=Math.ceil(events.length/limit);
  const [at,set]=useState(0);
  const {closed,handles,pending,done}=batchState(limit,at);
  return <>
    <div className="journal-batch">
      {events.map(id=>{
        const state=closed.includes(id)?'Closed':pending.includes(id)?'Waiting':'Returned';
        return <span data-state={state} key={id}><b>{id}</b>{state}</span>;
      })}
    </div>
    <Readout label={'Call '+(at+1)+' · '+(done?'ERROR_NO_MORE_ITEMS':handles.length+' returned')}>
      {done?'The query has ended. All three individual event handles have been closed.':
        'Inspect '+handles.join(', ')+'. '+pending.length+' waiting. Close this batch before the next call.'}
    </Readout>
    <button type="button" onClick={()=>set(at===last?0:at+1)}>{done?'Restart query':'Close batch and advance'}</button>
  </>;
}

function Fields({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const [row,pick]=useState(0);
  const names=eventFields[at]??eventFields[chosen];
  const entry=eventData[names[row]??names[0]];
  return <>
    <ExploreOptions title="Compare rendering selections" labels={['ID','Provider + ID','Channel + provider']}
      active={at} choose={i=>{set(i);pick(0)}}/>
    <div className="journal-fields">{names.map((name,i)=>
      <button key={name} type="button" onClick={()=>pick(i)} aria-pressed={row===i}>
        <b>{i+1} · {name}</b><span>{eventData[name].value}</span>
      </button>)}</div>
    <Readout label={entry.path}>
      Position {row+1} of {names.length} · {entry.value}. PropertyCount counts entries. BufferUsed counts bytes.
    </Readout>
  </>;
}

function Message({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const [page,change]=useState(7);
  const message=at===0?'Page '+page+' was saved.':messages[at];
  return <>
    <ExploreOptions title="Format another part of event 42" labels={['Event','Level','Provider']} active={at} choose={set}/>
    <label>Compare with page {page}
      <input type="range" min="1" max="20" value={page} onChange={e=>change(e.currentTarget.valueAsNumber)}/>
    </label>
    <Readout label={message}>
      {at===0?'The page number fills an insertion.':'This label stays the same for every page.'} Capacity is 64 characters.
    </Readout>
  </>;
}

export function JournalFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'channel':return <Variant chosen={chosen}/>;
      case 'publisher':return <Variant publisher chosen={chosen}/>;
      case 'batch':return <Batches chosen={chosen}/>;
      case 'fields':return <Fields chosen={chosen}/>;
      case 'message':return <Message chosen={chosen}/>;
    }
  }
  return <Probe summary={journalResult(picture)??''}>{panel()}</Probe>;
}
