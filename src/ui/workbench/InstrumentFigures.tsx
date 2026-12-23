import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { instrumentResult, definitions, fields, qualifiers, samples, limits, amounts, where, nextBatch } from '../../domain/instrument-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/instrument-figures.css';

type Picture=Drawing<'instrument'>;
type Chosen={chosen:0|1|2};
function Schema({chosen,origin=false}:Chosen&{origin?:boolean}){
  const [position,choose]=useState<number>(origin?chosen:chosen===1?2:0);
  const current=origin?chosen:chosen===1?2:0;
  const all=!origin&&chosen===0;
  const match=all||current===position;
  return <>
    <div className="wb-classes">
      {definitions.map((name,i)=><button type="button" key={name} onClick={()=>choose(i)}
        aria-pressed={position===i} data-included={all||current===i}>
        <span><small>{i?'Extends '+definitions[i-1]:'Base class'}</small>{name}</span>
        <b>{fields[i]} {i===0&&'· Key'}</b>
      </button>)}
    </div>
    <Readout label={definitions[position]+' · '+fields[position]}>
      {origin?match?'This is the declaration site for the requested property.':
        'This level introduced a different field. The selected property comes from '+definitions[current]+'.':
        match?'This field is included in the returned name set.':'This field is excluded by the selected flag.'}
    </Readout>
    <small>Choose a class to inspect its declaration. A solid left bar marks the query result.</small>
  </>;
}

function Qualifiers({chosen}:Chosen){
  const [n,change]=useState(125);
  const limit=chosen===1?0:chosen===2?500:125;
  return <>
    <div className="wb-scale">
      <span style={{width:n/5+'%'}}/>
      <b style={{left:'25%'}}/>
      <i style={{left:limit/5+'%'}}/>
    </div>
    <div className="bar"><small>0 ms</small><b>Sample · 125 ms</b><small>500 ms</small></div>
    <label>Compare a delay · {n} ms
      <input type="range" aria-label="Comparison delay" min={0} max={500} value={n} onChange={e=>change(e.target.valueAsNumber)}/>
    </label>
    <ExploreOptions title="Scale positions" labels={['Minimum','Sample B','Maximum']} active={[0,125,500].indexOf(n)}
      choose={i=>change([0,125,500][i]??0)}/>
    <Readout label={qualifiers[chosen]}>
      {n} milliseconds · {n/1000} seconds. {n===0?'At the lower bound.':n===500?'At the upper bound.':'Inside the range.'}
      {' '}The stored measurement remains at 125 ms.
    </Readout>
  </>;
}

function Query({chosen}:Chosen){
  const [position,choose]=useState(1);
  const row=samples[position]??samples[1];
  const limit=limits[chosen];
  const match=where(limit);
  return <>
    <code className="wb-query">SELECT Tag, DelayMs FROM Atlas_Sample WHERE DelayMs &gt;= {limit}</code>
    <div className="wb-table">{samples.map((item,i)=>
      <button type="button" key={item.tag} aria-pressed={position===i} onClick={()=>choose(i)}>
        <b>{item.tag}</b><span>{item.delay} ms</span><strong data-included={match.includes(item)}>
          {match.includes(item)?'Kept':'Excluded'}</strong>
      </button>)}</div>
    <Readout label={row.tag+' · '+row.delay+(match.includes(row)?' ≥ ':' < ')+limit}>
      {row.delay===limit?'Equality qualifies. ':''}{match.includes(row)?'This row meets the condition.':'The measurement is below the threshold.'}
      {' '}{match.length} matches in the recorded set.
    </Readout>
  </>;
}

function Enumeration({chosen}:Chosen){
  const size=amounts[chosen];
  const [index,step]=useState(0);
  const total=Math.floor(samples.length/size)+1;
  const pos=index*size;
  const batch=nextBatch(size,pos);
  return <>
    <div className="wb-batches">
      {samples.map((item,i)=><div key={item.tag} data-active={batch.rows.includes(item)}>
        <b>{item.tag}</b><small>{i<pos?'Earlier':batch.rows.includes(item)?'In batch':'Waiting'}</small>
      </div>)}
    </div>
    <ExploreOptions title={'Preview calls · up to '+size+' per batch'}
      labels={Array.from({length:total},(_,i)=>'Call '+(i+1))} active={index} choose={step}/>
    <Readout label={batch.status+' · '+batch.rows.length+' returned'}>
      {batch.rows.length?'Process '+batch.rows.map(item=>item.tag).join(', ')+'. ':'No returned objects. '}
      {batch.remaining} waiting. {batch.status==='WBEM_S_FALSE'?'The enumeration has ended.':
        batch.remaining?'The next call starts at '+samples[batch.next]?.tag+'.':'A final empty call can now report the end.'}
    </Readout>
  </>;
}

export function InstrumentFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'names':return <Schema chosen={chosen}/>;
      case 'origin':return <Schema origin chosen={chosen}/>;
      case 'qualifiers':return <Qualifiers chosen={chosen}/>;
      case 'query':return <Query chosen={chosen}/>;
      case 'batch':return <Enumeration chosen={chosen}/>;
    }
  }
  return <Probe summary={instrumentResult(picture)??''}>{panel()}</Probe>;
}
