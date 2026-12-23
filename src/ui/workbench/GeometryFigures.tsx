import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { geometryResult, extents, gibibyte, layouts, lengths, partitions, sectorAt, sectors } from '../../domain/geometry-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/geometry-figures.css';

type Picture=Drawing<'geometry'>;
type Chosen={chosen:0|1|2};

function Layout({chosen}:Chosen){
  const [index,set]=useState<number>(chosen);
  const [slot,pick]=useState(0);
  const {type,slots}=layouts[index]??layouts[chosen];
  return <>
    <ExploreOptions title="Compare partition styles" labels={layouts.map(row=>row.type)} active={index}
      choose={i=>{set(i);pick(0)}}/>
    {slots.length>0&&<div className="geometry-slots">
      {slots.map((used,i)=>({used,i})).map(({used,i})=>
        <button key={type+'-'+(i+1)} type="button" aria-label={'Entry '+(i+1)} onClick={()=>pick(i)}
          aria-pressed={slot===i} data-used={used}>
          <b>{i+1}</b><small>{used?'Used':'Empty'}</small>
        </button>)}
    </div>}
    <Readout label={type+' · '+slots.length+' entries'}>
      {slots.length?'Entry '+(slot+1)+(slots[slot]?' contains a partition.':' has type zero and contributes no partition.'):'There is no recognized partition table in this sample.'}
    </Readout>
  </>;
}

function Partition({chosen}:Chosen){
  const [index,set]=useState<number>(chosen);
  const record=partitions[index]??partitions[chosen];
  return <>
    <ExploreOptions title="Select a partition ID" labels={partitions.map(item=>item.id)} active={index} choose={set}/>
    <div className="figure-facts">
      {partitions.map(item=><div key={item.id} data-active={item.type===record.type}>
        <span>{item.id} · {item.size}</span><b>{item.type}</b></div>)}
    </div>
    <Readout label={record.symbol}>
      {record.type===partitions[0].type?'Only A carries this type.':'B and C match by type. The ID selects '+record.id+' alone.'}
    </Readout>
  </>;
}

function Extent({chosen}:Chosen){
  const [at,set]=useState<0|1|2>(chosen);
  const {ready,rows,capacity,needed}=extents(at);
  const [active,pick]=useState(0);
  const row=rows[active];
  return <>
    <ExploreOptions title="Inspect an extent query" labels={['A','B · short','B · retry']} active={at}
      choose={i=>{set(i as 0|1|2);pick(0)}}/>
    <div className="geometry-extents">
      {rows.map((entry,i)=>
        <button type="button" key={entry.disk} onClick={()=>pick(i)} aria-pressed={active===i}>
          <b>Disk {entry.disk}</b>
          <span aria-hidden="true"><i style={{left:entry.offset+'%',width:entry.length+'%'}}/></span>
          <small>{entry.length} MiB</small>
        </button>)}
    </div>
    <Readout label={'Buffer holds '+capacity+' · need '+needed}>
      {ready&&row?'Disk '+row.disk+' · starts at '+row.offset+' MiB. The first position beyond this run is '+row.end+' MiB. Each lane shows the first 100 MiB.':
        'Read the count and retry. The record list is incomplete.'}
    </Readout>
  </>;
}

function Length({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const [unit,convert]=useState(1);
  const amount=lengths[at]??lengths[chosen];
  return <>
    <ExploreOptions title="Change the query target" labels={['Disk','Partition','Volume']} active={at} choose={set}/>
    <div className="geometry-blocks" aria-hidden="true">
      {Array.from({length:8},(_,i)=>i).map(i=><span data-on={i<amount} key={i}/>)}
    </div>
    <ExploreOptions title="Display the same Length" labels={['Bytes','GiB']} active={unit} choose={convert}/>
    <Readout label={unit?amount+' GiB':amount*gibibyte+' bytes'}>
      Each filled cell represents 1 GiB. {amount} × 1073741824 = {amount*gibibyte} bytes.
    </Readout>
  </>;
}

function Sectors({chosen}:Chosen){
  const [at,set]=useState<0|1|2>(chosen);
  const [unit,pick]=useState(0);
  const {logical,physical}=sectors[at];
  const slots=physical/logical;
  const range=sectorAt(at,unit);
  return <>
    <ExploreOptions title="Inspect a physical unit" labels={['512 native','512 emulated','4K native']}
      active={at} choose={i=>{set(i as 0|1|2);pick(0)}}/>
    <div className="geometry-blocks">
      {Array.from({length:slots},(_,i)=>i).map(i=><span data-on={i===unit} key={i}>{i+1}</span>)}
    </div>
    {slots>1&&<label>Logical sector {unit+1}
      <input type="range" value={unit+1} min="1" max={slots} onChange={e=>pick(e.currentTarget.valueAsNumber-1)}/>
    </label>}
    <Readout label={physical+' ÷ '+logical+' = '+slots}>
      Bytes {range?.start}–{range?.last} in this aligned physical unit belong to logical sector {unit+1}.
    </Readout>
  </>;
}

export function GeometryFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'layout':return <Layout chosen={chosen}/>;
      case 'entry':return <Partition chosen={chosen}/>;
      case 'span':return <Extent chosen={chosen}/>;
      case 'length':return <Length chosen={chosen}/>;
      case 'sectors':return <Sectors chosen={chosen}/>;
    }
  }
  return <Probe summary={geometryResult(picture)??''}>{panel()}</Probe>;
}
