import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { metricsResult, queries, readings, fields, depths, summary, jobSamples, rateBetween } from '../../domain/metrics-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/metrics-figures.css';

type Picture=Drawing<'metrics'>;
type Chosen={chosen:0|1|2};
function Query({chosen}:Chosen){
  const group=queries[chosen];
  const [index,pick]=useState(0);
  const item=group[index]??group[0];
  return <>
    <div className="metric-batch" data-single={group.length===1}>
      <b>{chosen===2?'PDH_NO_DATA':'ERROR_SUCCESS'}</b>
      {group.map((record,i)=><button key={record.name} type="button" aria-pressed={i===index}
        aria-label={'Inspect queue '+record.name} onClick={()=>pick(i)}>
        <b>{record.name}</b><small>{record.available?'Available':'Missing'}</small>
      </button>)}
    </div>
    <Readout label={item.name+' · '+(item.available?'Reading available':'Instance missing')}>
      {item.available?'The prepared reading for '+item.name+' passed its individual status check.':
        group.length===1?'The only instance requested is absent, so this collection reports no data.':
        'The group succeeded but West has no usable measurement. Check every counter.'}
    </Readout>
  </>;
}

function Validity({chosen}:Chosen){
  const [stage,choose]=useState(1);
  const {value,status}=readings[chosen];
  return <>
    <div className="metric-sample">
      <span>Previous</span><span>Current</span>
      <div><i style={{height:'50%'}}/><b>4</b></div>
      <div data-gap={value===null}>{value!==null&&<i style={{height:(value/8*100)+'%'}}/>}<b>{value??'Gap'}</b></div>
    </div>
    <ExploreOptions title="Which status are you reading?" labels={['Function','Data']} active={stage} choose={choose}/>
    <Readout label={stage?'PDH_CSTATUS_'+status:'ERROR_SUCCESS'}>
      {stage?value===null?'No valid reading. Leave a gap.':'Plot '+value+' as a real measurement.':'A record was returned. Check CStatus before drawing a point.'}
    </Readout>
  </>;
}

function Rate({chosen}:Chosen){
  const [start,select]=useState<number>(chosen);
  const pair=rateBetween(start,3);
  if(!pair)return null;
  const x=(time:number)=>34+time*38;
  const y=(count:number)=>143-count*.75;
  const points=jobSamples.map(item=>x(item.time)+','+y(item.count)).join(' ');
  return <>
    <svg className="metric-graph" viewBox="0 0 300 178" role="img" aria-label="Completed jobs at seconds 0, 2, 5 and 6 are 40, 60, 140 and 160. The straight line joins the two chosen samples.">
      {[0,40,80,120,160].map(tick=><g key={tick}>
        <path d={'M34 '+y(tick)+'h228'} stroke="var(--subtle)"/>
        <text x="26" y={y(tick)+4} textAnchor="end">{tick}</text></g>)}
      <polyline points={points} stroke="var(--muted)" strokeWidth="1.5" strokeDasharray="3 4" fill="none"/>
      <path d={'M'+x(pair.earlier.time)+' '+y(pair.earlier.count)+'H262V23Z'} fill="var(--selected)" fillOpacity=".7"
        stroke="var(--control)" strokeDasharray="3 4"/>
      <line x1={x(pair.earlier.time)} y1={y(pair.earlier.count)} x2="262" y2="23" stroke="var(--link)" strokeWidth="2.5"/>
      {jobSamples.map((item,i)=><g key={item.time}>
        <circle cx={x(item.time)} cy={y(item.count)} r={i===start||i===3?5:3} fill={i===start||i===3?'var(--link)':'var(--ink2)'}/>
        <text x={x(item.time)} y="163" textAnchor="middle">{item.time} s</text>
      </g>)}
    </svg>
    <ExploreOptions title="Compare starting times · newest at 6 s" labels={['0 s','2 s','5 s']} active={start} choose={select}/>
    <Readout label={pair.jobs+' jobs ÷ '+pair.seconds+' s = '+pair.rate+' jobs/s'}>
      The count rises from {pair.earlier.count} to 160. {start===chosen?'This interval matches the snippet.':'This comparison leaves the snippet unchanged.'}
    </Readout>
  </>;
}

function Format({chosen}:Chosen){
  const [field,pick]=useState<number>(chosen);
  const record=fields[chosen];
  return <>
    <div className="figure-facts">
      <div><span>Format</span><b>PDH_FMT_{record.format}</b></div>
      <div data-active={field===chosen}><span>Member</span><b>{fields[field]?.member}</b></div>
    </div>
    <ExploreOptions title="Choose a member to read" labels={fields.map(item=>item.member)} active={field} choose={pick}/>
    <Readout label={field===chosen?'Matching field · '+record.value:'Different format'}>
      {field===chosen?'The status is valid and the member matches the requested representation.':
        'These fields share storage. Read '+record.member+' for this call.'}
    </Readout>
  </>;
}

function Stats({chosen}:Chosen){
  const [stat,select]=useState(1);
  const series=depths[chosen],values=summary(series);
  const name=['Minimum','Mean','Maximum'];
  const result=stat===0?values.min:stat===1?values.mean:values.max;
  return <>
    <div className="metric-bars" role="img" aria-label={'Queue readings '+series.join(', ')+'. '+name[stat]+' '+result+'.'}>
      {['A','B','C','D'].map((letter,i)=>{
        const value=series[i]??0;
        return <div key={letter} data-match={value===result}><b>{value}</b>
          <span style={{height:(value/16*100)+'%'}}/><small>{letter}</small>
        </div>;
      })}
      <i style={{bottom:(result/16*100)+'%'}}/>
    </div>
    <ExploreOptions title="Move the comparison line" labels={name} active={stat} choose={select}/>
    <Readout label={name[stat]+' · '+result}>
      {stat===1?series.join(' + ')+' = '+values.sum+'. Divide by four to get '+values.mean+'.':
        'Samples '+['A','B','C','D'].filter((_,i)=>series[i]===result).join(', ')+' meet the line. The range is '+(values.max-values.min)+'.'}
    </Readout>
  </>;
}

export function MetricsFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'query':return <Query chosen={chosen}/>;
      case 'validity':return <Validity chosen={chosen}/>;
      case 'rate':return <Rate chosen={chosen}/>;
      case 'format':return <Format chosen={chosen}/>;
      case 'stats':return <Stats chosen={chosen}/>;
    }
  }
  return <Probe summary={metricsResult(picture)??''}>{panel()}</Probe>;
}
