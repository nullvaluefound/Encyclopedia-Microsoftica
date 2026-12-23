import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { storageResult, counts, fileLength, halves, pipes, queues, ranges, readings, reportLengths, snapshots, sparseRanges, timeOrder, visits } from '../../domain/storage-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import '../styles/storage-figures.css';

type Picture=Drawing<'storage'>;
type Chosen={chosen:0|1|2};

function Scans({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const order=visits[at]??[];
  const [turn,move]=useState(0);
  return <>
    <ExploreOptions title="Compare read hints" labels={['Sequential','Random','None']} active={at}
      choose={index=>{set(index);move(0)}}/>
    {!!order.length&&<>
      <div className="storage-array">{[1,2,3,4].map(block=>
        <b key={block} data-active={order[turn]===block} data-seen={order.slice(0,turn).some(n=>n===block)}>#{block}</b>)}</div>
      <button type="button" onClick={()=>move((turn+1)%order.length)}>{turn===3?'Restart reads':'Next read'}</button>
    </>}
    <Readout label={order.length?'Read '+(turn+1)+' · block '+order[turn]:'Order unspecified'}>
      {order.length?'Example order '+order.join(' → ')+'. A hint describes intent and leaves caching decisions to the system.':'This example supplies no read hint.'}
    </Readout>
  </>;
}

function Fields({chosen}:Chosen){
  const [at,set]=useState<0|1|2>(chosen);
  const pair=halves[at];
  return <>
    <ExploreOptions title="Compare standard attribute records" labels={['Small file','Large file','Folder']} active={at} choose={i=>set(i as 0|1|2)}/>
    <div className="figure-pair">
      <div data-active={!!pair}><small>High 32</small><b>{pair?.high??'Ignore'}</b></div>
      <div data-active={!!pair}><small>Low 32</small><b>{pair?.low??'Ignore'}</b></div>
    </div>
    <Readout label={pair?fileLength(at)+' bytes':'Directory flag set'}>
      {pair?<>{pair.high} × 2<sup>32</sup> + {pair.low}. Use both halves to reconstruct the byte count.</>:'Skip size formatting for this record.'}
    </Readout>
  </>;
}

function Holes({chosen}:Chosen){
  const [bits,set]=useState<readonly boolean[]>(ranges[chosen]);
  const {physical,logical,gaps}=sparseRanges(bits);
  const blocks=bits.map((used,i)=>({used,i,offset:i*4}));
  return <>
    <fieldset className="figure-picker"><legend>Toggle allocation · 4 MiB per range</legend>
      <div>{blocks.map(({used,i,offset})=><button type="button" key={offset} aria-pressed={used}
          aria-label={'Range '+(i+1)} onClick={()=>set(bits.map((value,k)=>i===k?!value:value))}>
        {i+1} · {used?'Data':'Gap'}
      </button>)}</div>
    </fieldset>
    <div className="storage-array">{blocks.map(({used,offset})=><b key={offset} data-active={used}>{used?'4':'–'}</b>)}</div>
    <Readout label={physical+' MiB stored · '+logical+' MiB long'}>
      {gaps*4} MiB in gaps. Flipping allocation leaves the logical length fixed in this model.
    </Readout>
    <button type="button" onClick={()=>set(ranges[chosen])}>Restore ranges</button>
  </>;
}

function Time({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const minutes=(at-1)*5;
  return <>
    <ExploreOptions title="Change the first UTC value" labels={readings} active={at} choose={set}/>
    <Rail items={['Before','Noon','After']} active={at}/>
    <Readout label={timeOrder[at]}>
      {minutes?(minutes>0?'+':'−')+Math.abs(minutes):0} minutes from noon. The comparison reports order only.
    </Readout>
  </>;
}

function Shadow({chosen}:Chosen){
  const {before,later}=snapshots[chosen];
  const [at,set]=useState(0);
  const members=at?later:before;
  return <>
    <ExploreOptions title={'Set '+(chosen+1)+' · compare lists'} labels={['When created','Current list']} active={at} choose={set}/>
    <div className="storage-array">{before.map(volume=>
      <b key={volume} data-active={members.some(name=>name===volume)}>{volume} · {members.some(name=>name===volume)?'In':'Out'}</b>
    )}</div>
    <Readout label={members.length+' listed · '+before.length+' at creation'}>
      The saved record retains the original count. The present-day list is separate scenario data.
    </Readout>
  </>;
}

function Driver({chosen}:Pick<Picture,'chosen'>){
  const [at,set]=useState<number>(chosen);
  const {waiting,delivered}=queues[at]??queues[chosen];
  return <>
    <ExploreOptions title="Switch queue snapshots" labels={['Busy','Last job','Waiting','Empty']} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active={!!waiting.length}><small>In queue</small><b>{waiting.join(' · ')||'Empty'}</b></div>
      <div data-active={!!delivered.length}><small>With driver</small><b>{delivered.join(' · ')||'None'}</b></div>
    </div>
    <Readout label={waiting.length+delivered.length+' unfinished'}>
      {waiting.length} waiting + {delivered.length} delivered. A request can leave the queue and remain unfinished.
    </Readout>
  </>;
}

function Endpoint({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const count=counts[at]??0;
  return <>
    <ExploreOptions title="Inspect alternate settings" labels={['0','1','2']} active={at} choose={set}/>
    <div className="storage-array">{['A','B','C'].map((label,i)=>
      <b key={label} data-active={i<count}>{label} · {i<count?'Yes':'–'}</b>)}</div>
    <Readout label={'Interface 2 · '+count+' data endpoint'+(count===1?'':'s')}>
      Reading a descriptor leaves the selected setting unchanged.
    </Readout>
  </>;
}

function Pipe({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const {id,incoming,mode,size}=pipes[at]??pipes[chosen];
  return <>
    <ExploreOptions title="Compare pipe indices" labels={['0','1','2']} active={at} choose={set}/>
    <div className="storage-wire"><b>Tablet</b><span aria-hidden="true" data-reverse={!incoming}>{incoming?'→':'←'}</span><b>Host</b></div>
    <Readout label={id+' · '+mode+' · '+(incoming?'IN':'OUT')}>
      {incoming?'Tablet to host':'Host to tablet'} · {size} bytes per packet at most.
    </Readout>
  </>;
}

function Reports({chosen}:Chosen){
  const [at,set]=useState(0);
  const length=reportLengths[chosen];
  return <>
    <div className="storage-array">{Array.from({length},(_,i)=>i).map(i=>
      <b key={'offset'+i} data-active={at===i}>{i===0?'ID':i}</b>)}</div>
    <label>Inspect byte offset {at}<input type="range" min="0" max={length-1} step="1" value={at} onChange={e=>set(e.currentTarget.valueAsNumber)}/></label>
    <Readout label={at?'Data byte '+at:'Report ID'}>
      {length} bytes in the buffer. The ID occupies offset zero, leaving {length-1} bytes for data.
    </Readout>
  </>;
}

export function StorageFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    if(scene==='queue')return <Driver chosen={chosen}/>;
    if(chosen===3)return null;
    switch(scene){
      case 'cache':return <Scans chosen={chosen}/>;
      case 'fields':return <Fields chosen={chosen}/>;
      case 'holes':return <Holes chosen={chosen}/>;
      case 'time':return <Time chosen={chosen}/>;
      case 'shadow':return <Shadow chosen={chosen}/>;
      case 'endpoint':return <Endpoint chosen={chosen}/>;
      case 'pipe':return <Pipe chosen={chosen}/>;
      case 'reports':return <Reports chosen={chosen}/>;
    }
  }
  return <Probe summary={storageResult(picture)??''}>{panel()}</Probe>;
}
