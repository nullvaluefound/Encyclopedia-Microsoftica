import { useState } from 'react';
import { activeGuid, cases, clearCount, energyResult, events, idleStatus, machines, plans } from '../../domain/energy-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';
import '../styles/energy-figures.css';

type Picture=Drawing<'energy'>;
type Choice={chosen:Picture['chosen']};
const flags=['AoAc','SystemS3','SystemS4','HiberFilePresent'] as const;
const info=[
  'S0 low-power idle support. The sample Modern Standby system does not use S3.',
  'Traditional sleep support with state kept in refreshed memory.',
  'Support for S4 hibernation. This bit cannot establish whether a file is present.',
  'Presence of the hibernation file, distinct from support for hibernation.',
];

function Capabilities({chosen}:Choice){
  const [selected,set]=useState(0);
  const machine=machines[chosen];
  const key=flags[selected]??flags[0];
  return <>
    <b>{machine.name} · Capability flags</b>
    <div className="energy-flags">
      {flags.map((flag,i)=><button type="button" key={flag} aria-pressed={selected===i} onClick={()=>set(i)}>
        {flag}<span data-on={machine[flag]}>{machine[flag]?'Yes':'No'}</span>
      </button>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{key} · {machine[key]?'True':'False'}</b><span>{info[selected]}</span>
    </div>
  </>;
}

function Plan({chosen}:Choice){
  const [reordered,sort]=useState(false);
  const list=reordered?[plans[2],plans[0],plans[1]]:plans;
  const id=plans[chosen].guid;
  return <>
    <b>Active scheme · {activeGuid}</b>
    <div className="plan-grid">{list.map((plan,index)=>
      <div key={plan.guid} data-focus={id===plan.guid}>
        <small>Index {index}</small>
        <b>{plan.guid}</b>
        <span>{plan.name}</span>
        <small data-active={plan.guid===activeGuid}>{plan.guid===activeGuid?'Active':'Inactive'}</small>
      </div>)}
    </div>
    <button type="button" aria-pressed={reordered} onClick={()=>sort(!reordered)}>
      <Icon name="reset" size={15}/>{reordered?'Original order':'Reorder the list'}
    </button>
    <div className="chip-readout" role="status">
      <b>{plans[chosen].name} · GUID {id} · index {list.findIndex(plan=>plan.guid===id)}</b>
      <span>{reordered?'Comparison only. The same identifier now occupies a different position. Travel stays active.':'Reorder the example to see what changes when an identifier moves.'}</span>
    </div>
  </>;
}

function Timeout({chosen}:Choice){
  const [seconds,set]=useState(0);
  const plan=plans[chosen];
  const horizon=Math.max(plan.AC,300);
  return <>
    <b>{plan.name} · Display inactivity</b>
    <div className="idle-comparison">
      {(['DC','AC'] as const).map(source=>{
        const limit=plan[source];
        return <div key={source} data-reached={limit>0&&seconds>=limit}>
          <span><b>{source}</b> {limit?limit+' s':'Never'}</span>
          <b>{idleStatus(limit,seconds)}</b>
          <div aria-hidden="true">
            <span style={{width:(seconds/horizon*100)+'%'}}/>
            {!!limit && <i style={{left:limit/horizon*100+'%'}}/>}
          </div>
        </div>;
      })}
    </div>
    <input type="range" min="0" max={horizon} value={seconds} aria-valuetext={seconds+' seconds'}
      aria-label="Inactivity in seconds" onChange={e=>set(Number(e.target.value))}/>
    <div className="figure-choices">
      {Array.from(new Set([0,...(plan.DC?[plan.DC-1,plan.DC]:[60]),horizon])).map(value=>
        <button type="button" key={value} onClick={()=>set(value)} aria-pressed={value===seconds}>{value} s</button>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{seconds} s elapsed · DC {idleStatus(plan.DC,seconds)}</b>
      <span>Vertical ticks mark timeouts. The shaded bars share a {horizon}-second scale. AC is a separate policy read.</span>
    </div>
  </>;
}

function Counts({chosen}:Choice){
  const item=cases[chosen];
  const result=clearCount(item,item.clear);
  const [now,set]=useState(result);
  const same=now.system===result.system&&now.display===result.display;
  return <>
    <b>After clearing {item.clear} once</b>
    <div className="request-counts">
      <div><b>Type</b><span>Before</span><span>Code</span><span>Now</span></div>
      {(['system','display'] as const).map(type=>
        <div key={type} data-cleared={type===item.clear}>
          <b>{type}</b><span>{item[type]}</span><b>{result[type]}</b><span>{now[type]}</span>
        </div>)}
    </div>
    <div className="figure-choices">
      {(['system','display'] as const).map(type=><button type="button" key={type} disabled={!now[type]}
        onClick={()=>set(clearCount(now,type))}>Clear {type}</button>)}
      {!same && <button type="button" onClick={()=>set(result)}>Back to code result</button>}
    </div>
    <div className="chip-readout" role="status">
      <b>{now.system+now.display} outstanding · System {now.system} · Display {now.display}</b>
      <span>{now.system+now.display?'Try balancing the remaining counts. Only the Now column changes.':'Balanced on this object. The system can still be active for other reasons.'}</span>
    </div>
  </>;
}

const stages=['Register','Receive','Interpret','Release'];
function Event({chosen}:Choice){
  const [step,set]=useState(0);
  const {guid,payload,meaning}=events[chosen];
  const lines=[
    'Save the notification handle. The integer value arrives later.',
    'The window receives a change with a four-byte payload. Inspect the matching GUID before interpreting it.',
    'Under this GUID, the payload '+payload+' means '+meaning+'.',
    'Unregister using the saved notification handle. The window has a separate handle.',
  ];
  return <>
    <div className="event-header">
      <b>{guid}</b><span>{step===0?'HPOWERNOTIFY':step===1?'DWORD · '+payload:step===2?payload+' · '+meaning:'Registration released'}</span>
    </div>
    <div className="energy-stages">
      {stages.map((stage,index)=><button type="button" key={stage} aria-pressed={step===index} onClick={()=>set(index)}>
        <i>{index+1}</i>{stage}
      </button>)}
    </div>
    <div className="chip-readout" role="status"><b>{stages[step]}</b><span>{lines[step]}</span></div>
  </>;
}

export function EnergyFigure({picture}:{picture:Picture}){
  const {chosen,scene}=picture;
  return <div className="energy-figure">
    <span className="sr">{energyResult(picture)}</span>
    {scene==='state'?<Capabilities chosen={chosen}/>:scene==='plan'?<Plan chosen={chosen}/>:
      scene==='timeout'?<Timeout chosen={chosen}/>:scene==='counts'?<Counts chosen={chosen}/>:<Event chosen={chosen}/>}
  </div>;
}
