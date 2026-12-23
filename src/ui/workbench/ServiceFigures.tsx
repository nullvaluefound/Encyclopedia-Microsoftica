import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { serviceResult, registrations, modes, timings, effective, reports, supported, bits, accepts } from '../../domain/service-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import '../styles/service-figures.css';

type Picture=Drawing<'service'>;
type Chosen={chosen:0|1|2};
function Names({chosen}:Chosen){
  const [column,view]=useState(1);
  const {key,display}=registrations[chosen];
  const value=column?display:key;
  return <>
    <div className="figure-pair">
      <div data-active={!column}><small>Key</small><b>{key}</b></div>
      <div data-active={!!column}><small>Display</small><b>{display}</b></div>
    </div>
    <ExploreOptions title="Count wide elements" labels={['Internal key','Display name']} active={column} choose={view}/>
    <div className="service-units" aria-hidden="true">
      {Array.from({length:value.length+1},(_,n)=>n).map(n=>
        <span key={n} data-end={n===value.length}>{value[n]===' '?'␣':value[n]??'0'}</span>)}
    </div>
    <Readout label={value.length+' letters and spaces'}>{value.length+1} elements including NUL. {column?'The returned length excludes the final zero.':'The input uses the internal name.'}</Readout>
  </>;
}
function Startup({chosen}:Chosen){
  const [column,inspect]=useState(0);
  const {start,key}=registrations[chosen];
  return <>
    <div className="figure-facts">{registrations.map((item)=><div key={item.key} data-active={item.key===key}>
      <span>{item.key}</span><b>{item.start} · {modes[item.start]}</b>
    </div>)}</div>
    <ExploreOptions title="What does this record tell us?" labels={['Configured start','Live state']} active={column} choose={inspect}/>
    <Readout label={key}>{column?'Unknown from configuration. Read the current service status separately.':
      start===4?'Startup is disabled. The installed record still exists.':start===3?'This service can start on demand.':'Automatic startup is configured. Check the optional record for a delay.'}</Readout>
  </>;
}
function Delay({chosen}:Chosen){
  const [which,inspect]=useState(0);
  const actual=timings[chosen];
  const flag=which===0?actual.flag:!actual.flag;
  return <>
    <div className="figure-pair">
      <div data-active={actual.start===2}><small>Basic configuration</small><b>{modes[actual.start]}</b></div>
      <div data-active={flag}><small>Delay flag</small><b>{flag?'True':'False'}</b></div>
    </div>
    <ExploreOptions title="Compare a hypothetical change" labels={['As reported','Flip flag']} active={which} choose={inspect}/>
    <Rail items={['Regular','Delayed','Outside auto']} active={actual.start===3?2:flag?1:0}/>
    <Readout label={effective(actual.start,flag)}>{actual.start===3?'Demand start stays outside both automatic groups.':
      flag?'Delayed automatic start comes later. No exact delay is reported.':'No delay requested for this automatic service.'}</Readout>
  </>;
}
function Progress({chosen}:Chosen){
  const [selected,pick]=useState<number>(chosen);
  const item=reports[selected]??reports[chosen];
  return <>
    <Rail items={reports.map(r=>r.stage)} active={selected}/>
    <ExploreOptions title="Compare initialization reports" labels={['First report','Second report','Final report']} active={selected} choose={pick}/>
    <div className="figure-pair">
      <div data-active={item.checkpoint>0}><small>Checkpoint</small><b>{item.checkpoint}</b></div>
      <div data-active={item.hint>0}><small>Wait hint</small><b>{item.hint} ms</b></div>
    </div>
    <Readout label={(chosen===selected?'Simulated':'Comparison')+' · '+item.state}>
      {item.checkpoint?'Progress marker '+item.checkpoint+' and an estimate of '+item.hint+' ms. The counter has no fixed target.':'Startup is complete. No checkpoint or wait estimate applies.'}
    </Readout>
  </>;
}
function Controls({chosen}:Chosen){
  const [selected,pick]=useState(0);
  const mask=supported[chosen];
  const bit=bits[selected]??bits[0];
  const result=accepts(mask,bit.value);
  return <>
    <div className="service-mask">{[8,4,2,1].map(value=><div key={value} data-set={accepts(mask,value)} data-pick={value===bit.value}>
      <small>× {value}</small><b>{accepts(mask,value)?1:0}</b>
    </div>)}</div>
    <ExploreOptions title="Test a flag in this snapshot" labels={bits.map(bit=>bit.name)} active={selected} choose={pick}/>
    <Readout label={mask+' AND '+bit.value+' = '+(mask&bit.value)}>{bit.name} is {result?'advertised':'absent'} in this report. No control is sent.</Readout>
  </>;
}

export function ServiceFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'names':return <Names chosen={chosen}/>;
      case 'startup':return <Startup chosen={chosen}/>;
      case 'delay':return <Delay chosen={chosen}/>;
      case 'progress':return <Progress chosen={chosen}/>;
      case 'controls':return <Controls chosen={chosen}/>;
    }
  }
  return <Probe summary={serviceResult(picture)??''}>{panel()}</Probe>;
}
