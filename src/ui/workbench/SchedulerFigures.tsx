import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { schedulerResult, triggerSets, intervals, opportunities, cadence, marker, policies, overlap, snapshots } from '../../domain/scheduler-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/scheduler-figures.css';

type Picture=Drawing<'scheduler'>;
type Chosen={chosen:0|1|2};

function Rules({chosen}:Chosen){
  const [week,setWeek]=useState(0);
  const items=triggerSets[chosen];
  const days=week===0?1:week===1?7:14;
  const total=items.reduce<number>((n,text)=>n+(text.startsWith('Weekly')?Math.ceil(days/7):days),0);
  return <>
    <div className="scheduler-list">{items.map((item,i)=>
      <div key={item}><b>{i+1}</b><span>{item}</span></div>
    )}</div>
    <ExploreOptions title="Expand from Monday" labels={['One day','One week','Two weeks']} active={week} choose={setWeek}/>
    <Readout label={total+' planned starts'}>{items.length===1?'One rule':items.length+' rules'} in the definition, across {days===1?'one day':days+' days'}. Each Monday includes the weekly rule if present.</Readout>
  </>;
}

const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'] as const;
const calendar=Array.from({length:14},(_,i)=>i+1);
function Days({chosen}:Chosen){
  const [date,inspect]=useState(2);
  const interval=intervals[chosen];
  const ordered=opportunities(14,interval);
  return <>
    <div className="scheduler-grid">
      {weekdays.map(name=><span key={name}>{name}</span>)}
      {calendar.map(day=><b key={day} data-at={day===date} data-on={ordered.includes(day)}>{day}</b>)}
    </div>
    <label>Inspect day {date}
      <input type="range" min="1" max="14" value={date} onChange={e=>inspect(e.currentTarget.valueAsNumber)}/>
    </label>
    <Readout label={weekdays[(date-1)%7]+' · Day '+date}>
      {ordered.includes(date)?'Scheduled at 09:00.':'No marker on this date.'} {ordered.length} eligible dates in two weeks. Count {interval} {interval===1?'day':'days'} at a time from day 1.
    </Readout>
  </>;
}

const minutes=[0,15,30,45,60,75,90] as const;
function Period({chosen}:Chosen){
  const [index,setIndex]=useState(2);
  const offset=minutes[index]??0;
  const gap=cadence[chosen];
  const count=Math.floor(offset/gap)+1;
  return <>
    <div className="scheduler-period">{minutes.map(el=>
      <b key={el} data-at={el===offset} data-on={el%gap===0}>{marker(el)}</b>
    )}</div>
    <label>Move to {marker(offset)}
      <input type="range" min="0" max="6" value={index} onChange={e=>setIndex(e.currentTarget.valueAsNumber)}/>
    </label>
    <Readout label={marker(offset)+(offset%gap===0?' · Start marker':' · Between starts')}>
      {count} {count===1?'marker':'markers'} through this time. Next marker at {marker(count*gap)}, with {gap} minutes between starts.
    </Readout>
  </>;
}

function Instances({chosen}:Pick<Picture,'chosen'>){
  const [minute,move]=useState(35);
  const {a,b,finishA,startB,finishB}=overlap(chosen,minute);
  return <>
    <div className="instance-lanes">
      <span>A · 0–{finishA}</span>
      <div><b style={{width:(finishA/60)*100+'%'}}/><i style={{left:(minute/60)*100+'%'}}/></div>
      <span>B · {startB===undefined?'Skipped':startB+'–'+finishB}</span>
      <div>{startB!==undefined&&<b style={{width:(20/60)*100+'%',left:(startB/60)*100+'%'}}/>}<i style={{left:(minute/60)*100+'%'}}/></div>
    </div>
    <label>Minute {minute} of 60
      <input type="range" min="0" max="60" value={minute} onChange={e=>move(e.currentTarget.valueAsNumber)}/>
    </label>
    <Readout label={policies[chosen]+' · Minute '+minute}>A is {a}. B is {b}. The second request arrives at minute 30.</Readout>
  </>;
}

function States({chosen}:Pick<Picture,'chosen'>){
  const [at,choose]=useState(0);
  const record=snapshots[chosen];
  const observations=['Enabled','Queued work','Running work'];
  const facts=[record.enabled,record.waiting,record.active];
  return <>
    <div className="figure-facts">{observations.map((name,i)=>
      <div key={name} data-active={at===i}><span>{name}</span><b>{facts[i]?'Yes':'No'}</b></div>
    )}</div>
    <ExploreOptions title="Read this sample" labels={observations} active={at} choose={choose}/>
    <Readout label={record.name+' · '+observations[at]+' · '+(facts[at]?'Yes':'No')}>
      {['A disabled task cannot run until it is enabled.','The waiting example has an instance in the queue.','Running establishes at least one active instance.'][at]} These flags describe the sample at one instant.
    </Readout>
  </>;
}

export function SchedulerFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    if(scene==='instances')return <Instances chosen={chosen}/>;
    if(scene==='states')return <States chosen={chosen}/>;
    if(chosen===3)return null;
    switch(scene){
      case 'rules':return <Rules chosen={chosen}/>;
      case 'days':return <Days chosen={chosen}/>;
      case 'period':return <Period chosen={chosen}/>;
    }
  }
  return <Probe summary={schedulerResult(picture)??''}>{panel()}</Probe>;
}
