import {useState} from 'react';
import {balance,categories,code,costWords,coverage,domains,netlistResult,plans,reach,splitCost} from '../../domain/netlist-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/netlist-figures.css';

type Picture=Drawing<'netlist'>;
type Choice={chosen:Picture['chosen']};

function Reach({chosen}:Choice){
  const [field,choose]=useState(0);
  const current=coverage[field]??coverage[0];
  const mask=reach[chosen].bits;
  const matched=(mask&current.mask)!==0;
  return <>
    <div className="net-bits" aria-hidden="true">
      {Array.from({length:12},(_v,i)=>1<<(11-i)).map(bit=>
        <span key={bit} data-mark={current.mask===bit} data-set={(mask&bit)!==0}>{mask&bit?'1':'0'}</span>)}
    </div>
    <ExploreOptions title="Test one reported bit" labels={coverage.map(t=>t.label)} active={field} choose={choose}/>
    <Readout label={code(mask)+' & '+code(current.mask)+' · '+(matched?'Set':'Clear')}>
      {matched?'The selected indication is present. An application request can still have its own outcome.':
        mask===0?'This record reports a disconnected network.':
          'The selected bit is clear in this snapshot. Check the other reported scopes separately.'}
    </Readout>
  </>;
}

function Category({chosen}:Choice){
  const [question,select]=useState(0);
  const answers=[categories[chosen],'Check the connectivity flags of this network.','A label cannot tell you whether an application can access a service.'];
  return <>
    <div className="net-list">
      {categories.map((label,i)=><div key={label} data-active={i===chosen}>
        <code>{i}</code><b>{label}</b><span>{chosen===i?'Reported':''}</span></div>)}
    </div>
    <ExploreOptions title="What are you trying to learn?" labels={['Category','Internet reach','Application access']} active={question} choose={select}/>
    <Readout label={question===0?'This field answers it':'More information needed'}>{answers[question]}</Readout>
  </>;
}

function Domain({chosen}:Choice){
  const [field,select]=useState(0);
  const present=(value:boolean|null)=>value===null?'N/A':value?'Yes':'No';
  const row=domains[chosen];
  return <>
    <ExploreOptions title="Compare each network by" labels={['AD network','Computer authenticated']} active={field} choose={select}/>
    <div className="net-list">
      {domains.map(d=><div key={d.type} data-active={d===row}>
        <code>{d.type}</code><b>{d.label}</b><span>{present(field===0?d.ad:d.authenticated)}</span></div>)}
    </div>
    <Readout label={'Type '+row.type+' · '+present(field===0?row.ad:row.authenticated)}>
      {field===0?'Two types identify Active Directory networks. Only one also reports authentication by this computer.':
        row.ad?'This machine-level indication says nothing about an individual user’s permissions.':
          'The selected network is outside the AD cases. Authentication against that domain does not apply.'}
    </Readout>
  </>;
}

function Cost({chosen}:Choice){
  const [method,select]=useState(0);
  const value=costWords[chosen];
  const {base,level,condition}=splitCost(value);
  const actual=method===0?base:value;
  return <>
    <div className="figure-pair">
      <div data-active={method===1}>High · {code(value>>>16,4)}<b>{condition}</b></div>
      <div data-active="true">Low · {code(base,4)}<b>{level}</b></div>
    </div>
    <ExploreOptions title={'Test for '+level+' using'} labels={['Low word','Whole value']} active={method} choose={select}/>
    <code>{code(actual,8)} == {code(base,8)}</code>
    <Readout label={actual===base?'Match · '+level:'Missed the level'}>
      {method===0?'Only the low word is compared. Conditions in the high word remain available.':
        base===value?'The whole value matches only because the high flags happen to be clear.':
          'The extra flag changes the packed value. Recheck after separating the high word.'}
    </Readout>
  </>;
}

function Plan({chosen}:Choice){
  const [size,choose]=useState(250);
  const record=plans[chosen];
  const left=balance(record);
  const gap=left===null?null:left-size;
  return <>
    <div className="net-list">
      <div><b>Usage</b><span>{left===null?'0xFFFFFFFF · unknown':record.used+' MB'}</span></div>
      <div><b>Limit</b><span>{record.limit} MB</span></div>
    </div>
    {left!==null&&<div className="net-plan" aria-hidden="true">
      <span style={{width:record.used/record.limit*100+'%'}}/>
      <i style={{width:Math.min(size,left)/record.limit*100+'%'}}/>
      <b style={{width:Math.max(0,size-left)/record.limit*100+'%'}}/>
    </div>}
    <label>Proposed download · {size} MB
      <input type="range" min="50" max="500" step="50" value={size} onChange={e=>choose(Number(e.currentTarget.value))}/>
    </label>
    <Readout label={gap===null?'Estimate unavailable':gap>=0?gap+' MB left after download':-gap+' MB beyond estimate'}>
      {gap===null?'Usage was not reported. The limit alone cannot establish whether this would fit.':
        'The estimate compares a proposed size with the last report. The bar shows usage, the part that fits and any excess. No download starts.'}
    </Readout>
  </>;
}

export function NetListFigure({picture}:{picture:Picture}){
  const Component={reach:Reach,category:Category,domain:Domain,cost:Cost,plan:Plan}[picture.scene];
  return <div className="netlist-figure"><Probe summary={netlistResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
