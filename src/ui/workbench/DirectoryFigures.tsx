import { useState } from 'react';
import { cycleTicks, identityMatch, type Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';
import { BreakableName } from './BreakableName';

export function Cycle({picture}:{picture:Drawing<'cycle'>}) {
  const ticks=cycleTicks(picture.interval);
  const [i,inspect]=useState(0);
  const here=ticks[i];
  if(!here)return null;
  const dial=(angle:number,radius:number)=>[68+radius*Math.sin(angle),68-radius*Math.cos(angle)] as const;
  const hand=dial(here.minutes*Math.PI/60,46);
  return <div className="cycle-figure">
    <div className="cycle-dial">
      <svg aria-hidden="true" viewBox="0 0 136 136">
        <circle cx="68" cy="68" r="62" stroke="var(--control)" fill="var(--bench)"/>
        <circle cx="68" cy="68" r="57" fill="none" stroke="var(--subtle)" strokeWidth="4"/>
        {ticks.slice(0,-1).map(tick=>{
          const [x,y]=dial(tick.minutes*Math.PI/60,57);
          return <circle key={tick.minutes} cx={x} cy={y} r={tick.enabled?5:2.5}
            fill={tick.enabled?'var(--complete)':'var(--muted)'}/>;
        })}
        <path d={'M68 68L'+hand.join(' ')} stroke="var(--link)" strokeWidth="3" strokeLinecap="round"/>
        <circle cx="68" cy="68" r="22" fill="var(--selected)" stroke="var(--control)"/>
        <text x="68" y="72" textAnchor="middle" fill="var(--ink)" fontSize="12">{here.time}</text>
      </svg>
      <div>
        <b>02:00 – 04:00</b>
        <small>One turn covers 2 hours. Large dots mark possible starts every {picture.interval} minutes.</small>
      </div>
    </div>
    <label>Inspect time
      <input type="range" min="0" max="8" value={i} step="1" aria-valuetext={here.time}
        onChange={e=>inspect(e.target.valueAsNumber)}/>
    </label>
    <div className="cycle-hours">
      {ticks.map((slot,index)=><button key={slot.time} type="button" data-can-start={slot.enabled}
        aria-pressed={i===index} onClick={()=>inspect(index)} aria-label={'Inspect '+slot.time}>
        <Icon name={slot.enabled?'check':index===8?'close':'clock'} size={14}/>{slot.time}
      </button>)}
    </div>
    <div role="status" className="chip-readout"><b>{here.time}</b> · {here.enabled?
      'Possible start '+ticks.slice(0,i+1).filter(t=>t.enabled).length:here.minutes===120?'Closed · end excluded':
      'Open · between two starts'}</div>
  </div>;
}

export function Replicas({picture}:{picture:Drawing<'replicas'>}) {
  const [active,set]=useState(picture.chosen);
  const item=picture.fields[active];
  return <div className="replica-figure">
    <div className="replica-head"><span>Field</span><span>Home</span><span>Remote</span></div>
    {picture.fields.map(({attribute,value,included},i)=><button key={attribute} type="button"
      aria-label={'Compare '+attribute} aria-pressed={active===i} onClick={()=>set(i)}>
      <b><BreakableName name={attribute}/></b><span>{value}</span>
      <span>{included?<><Icon name="check" size={14}/>{value}</>:'Omitted'}</span>
    </button>)}
    {item&&<div className="chip-readout" role="status"><b>{item.attribute}</b> · {active===picture.chosen?'Lab input':'Comparison'} · {item.included?
      'Included in the partial replica':'Only shown in the home record'}</div>}
  </div>;
}

export function DirectoryNames({picture}:{picture:Drawing<'directory'>}){
  const {samples,chosen}=picture;
  const [probe,inspect]=useState(chosen?0:1);
  const match=identityMatch(samples,chosen,probe);
  const row=samples[probe];
  if(!match||!row)return null;
  return <div className="name-example">
    <b>Compare with snapshot {chosen+1}</b>
    <div className="name-grid">
      {samples.map(({label,unit,identity},i)=><button key={label+unit+identity} type="button"
        onClick={()=>inspect(i)} aria-label={'Compare snapshot '+(i+1)} aria-pressed={probe===i}>
        <strong>{i+1} · {unit}</strong><Icon name="down" size={14}/><span>{label}</span>
        <small>GUID {identity}</small>
      </button>)}
    </div>
    <div className="chip-readout" role="status">
      <code>CN={row.label},OU={row.unit},DC=atlas,DC=example</code>
      <b>{match.sameName?'Same path':'Different path'} · {match.sameObject?'same object':'different object'}</b>
    </div>
    <small>Compare a snapshot with the result above. Only the input controls change your snippet.</small>
  </div>;
}

export function SiteBranches({picture}:{picture:Drawing<'branches'>}){
  const {sites,chosen}=picture;
  const [i,focus]=useState(chosen);
  const hub=sites[i];
  const cost=sites[chosen]?.cost;
  return <div className="site-branches">
    <b>{picture.hub} · hub</b>
    <svg aria-hidden="true" viewBox="0 0 300 36" preserveAspectRatio="none">
      <path d="M150 0V36M50 36V15H250V36" fill="none" stroke="var(--control)" strokeWidth="1.5"/>
      <path d={'M150 0V15H'+(50+100*i)+'V36'} fill="none" stroke="var(--link)" strokeWidth="3"/>
    </svg>
    <div className="name-grid">
      {sites.map((site,index)=><button type="button" key={site.name} aria-pressed={i===index}
        onClick={()=>focus(index)} aria-label={'Inspect '+site.name}><b>{site.name}</b><span>{site.cost}</span></button>)}
    </div>
    {cost&&hub&&<div className="chip-readout" role="status">
      <b>{hub.name}</b> · {cost===hub.cost?'Current input':hub.cost/cost+' × selected cost'}
    </div>}
    <small>Logical links. The drawing uses equal spacing regardless of cost.</small>
  </div>;
}

export function PropertyArray({picture}:{picture:Drawing<'property'>}){
  return <div className="property-example">
    <code>{picture.name}</code>
    <div>Allows multiple values · {picture.many?'Yes':'No'}</div>
    <Icon name="down" size={18}/>
    <b>Array · {picture.values.length} {picture.values.length===1?'element':'elements'}</b>
    <div>{picture.values.map(value=><span key={value}>{value}</span>)}</div>
  </div>;
}
