import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { calendarResult, days, leap, februaryOrMarch, formats, rules, awake, marks } from '../../domain/calendar-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import '../styles/calendar-figures.css';

type Picture=Drawing<'calendar'>;
type Chosen={chosen:0|1|2};
function Dates({chosen}:Chosen){
  const [part,select]=useState(0);
  const date=days[chosen];
  const stamp=februaryOrMarch(date);
  const valid=stamp!==null;
  const low=stamp===null?'Unavailable':String(stamp%4294967296n);
  const high=stamp===null?'Unavailable':String(stamp/4294967296n);
  return <>
    <div className="calendar-grid">{[2023,2024].map(year=><div key={year}>
      <small>{year}</small>{['28 Feb','29 Feb','1 Mar'].map((label,i)=>{
        const missing=i===1&&!leap(year);
        const pick=date.year===year&&i===(date.month===2?1:2);
        return <span key={label} data-pick={pick} data-missing={missing}>{missing?'No day':label}</span>;
      })}
    </div>)}</div>
    <ExploreOptions title="Inspect a timestamp" labels={['Validity','High word','Low word']} active={part} choose={select}/>
    <Readout label={part===0?valid?'Valid date':'Invalid date':part===1?high:low}>
      {!valid?'The year 2023 has only 28 days in February. Ignore both output fields.':part?
        'Each word is unsigned. Multiply the high word by 2³² and add the low word.':'A leap year has a full calendar day between February 28 and March 1.'}
    </Readout>
  </>;
}
function Patterns({chosen}:Chosen){
  const [position,move]=useState(0);
  const {pattern,text}=formats[chosen];
  const char=text[position];
  return <>
    <div className="figure-facts"><div data-active="true"><span>Picture</span><b>{pattern}</b></div></div>
    <div className="service-units" aria-hidden="true">{Array.from({length:text.length+1},(_,n)=>n).map(n=>
      <span key={n} data-end={position===n}>{text[n]===' '?'␣':text[n]??'0'}</span>)}</div>
    <label>Wide position · {position+1} of {text.length+1}
      <input type="range" aria-label="Wide position" min={0} max={text.length} value={position} onChange={e=>move(e.target.valueAsNumber)}/>
    </label>
    <ExploreOptions title="Jump to a position" labels={['First digit','Terminator']} active={position===0?0:position===text.length?1:-1} choose={i=>move(i?text.length:0)}/>
    <Readout label={char===undefined?'NUL':char===' '?'Space':char}>
      {char===undefined?'Count the terminator too. This element ends the string.':'Position '+(position+1)+' is part of the visible label.'}
    </Readout>
  </>;
}
function Years({chosen}:Chosen){
  const [active,select]=useState<number>(chosen);
  const item=rules[active]??rules[0];
  const sundays=active===1?[7,14,21,28]:active===2?[2,9,16,23,30]:[];
  return <>
    <ExploreOptions title="Compare the sample years" labels={['Rule 2023','Rule 2024','Rule 2025']} active={active} choose={select}/>
    <div className="figure-pair">
      <div data-active={!!item.month}><small>Month</small><b>{item.month} · {item.name}</b></div>
      <div data-active={!!item.order}><small>Sunday number</small><b>{item.order||'None'}</b></div>
    </div>
    {!!item.month&&<Rail items={sundays.map(d=>item.name.slice(0,3)+' '+d)} active={item.order-1}/>}
    <Readout label={active===chosen?'Simulated year':'Comparison year'}>{item.month?
      'The selected Sunday is '+sundays[item.order-1]+' '+item.name+' '+item.year+'. The occurrence is counted within the month.':
      'Month zero means there is no daylight transition in this fictional record.'}</Readout>
  </>;
}
function Awake({chosen}:Chosen){
  const start=marks[chosen];
  const [now,move]=useState(60);
  const relative=awake(now)-awake(start);
  const sleeping=now>=15&&now<35;
  return <>
    <svg viewBox="0 0 300 128" className="working-clock" role="img" aria-label="Working seconds increase to 15, stay flat until second 35, then reach 40.">
      <rect x="90" y="13" width="80" height="90" fill="var(--selected)"/>
      <path d="M30 18V103H270" stroke="var(--muted)" fill="none"/>
      <path d="M30 103L90 73H170L270 23" stroke="var(--link)" strokeWidth="3" fill="none"/>
      <g textAnchor="middle" fontSize="12" fill="var(--ink2)">
        <text x="130" y="33">Sleep</text><text x="15" y="25">40</text><text x="15" y="76">15</text>
        {[0,15,35,60].map(t=><text x={30+t*4} y="121" key={t}>{t}s</text>)}
      </g>
      <path d={'M'+(30+start*4)+' 15V103'} stroke="var(--complete)" strokeWidth="2" strokeDasharray="3 3"/>
      <circle cx={30+now*4} cy={103-2*awake(now)} r="5" fill="var(--warning)" stroke="var(--code)" strokeWidth="2"/>
    </svg>
    <label>Elapsed since start · {now} s<input aria-label="Wall time" type="range" min={start} max="60" value={now} onChange={e=>move(e.target.valueAsNumber)}/></label>
    <ExploreOptions title="Read the timeline" labels={start===50?['Saved reading','End']:['Saved reading','During sleep','End']}
      active={now===start?0:now===60?start===50?1:2:now===25?1:-1} choose={i=>move(i===0?start:i===1&&start<25?25:60)}/>
    <Readout label={relative+' s awake since sample'}>{now-start} s elapsed · {sleeping?'Asleep, counter flat':'Working'} · {awake(now)*10000000} ticks since boot.</Readout>
  </>;
}

export function CalendarFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'dates':return <Dates chosen={chosen}/>;
      case 'patterns':return <Patterns chosen={chosen}/>;
      case 'years':return <Years chosen={chosen}/>;
      case 'awake':return <Awake chosen={chosen}/>;
    }
  }
  return <Probe summary={calendarResult(picture)??''}>{panel()}</Probe>;
}
