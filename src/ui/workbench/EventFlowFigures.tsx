import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { eventflowResult, categories, drawingFields, etwBytes, fields, levels, maskText, metaCapacity, passes } from '../../domain/eventflow-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/eventflow-figures.css';

type Picture=Drawing<'eventflow'>;
type Chosen={chosen:0|1|2};
function Levels({chosen}:Chosen){
  const [limit,set]=useState(1);
  const test=levels[chosen];
  const cap=limit+3;
  return <>
    <div className="ev-flow-levels">
      {['Critical','Error','Warning','Information','Verbose'].map((level,i)=>
        <div key={level} data-current={test===i+1} data-pass={i+1<=cap}>
          <span>{i+1}</span><b>{level}</b><span>{i+1<=cap?'In':'Out'}</span>
        </div>)}
    </div>
    <ExploreOptions title="Session level threshold" labels={['3','4','5']} active={limit} choose={set}/>
    <Readout label={test<=cap?'Prepare event':'Skip event'}>
      {'Level '+test+(test<=cap?' is within ':' is above ')+'the limit of '+cap+'. A quick test can rule out work. It cannot confirm delivery.'}
    </Readout>
  </>;
}
function Bits({chosen}:Chosen){
  const [which,set]=useState(0);
  const [need,requireBits]=useState(0);
  const any=categories[which]??3,all=need===0?2:need===1?3:0;
  const mask=categories[chosen];
  const result=passes(mask,any,all);
  return <>
    <div className="ev-masks">
      <div><span>Mask</span><span>Time</span><span>Draw</span></div>
      {[mask,any,all].map((v,i)=>{
        const label=i===0?'Event':i===1?'Any':'All';
        return <div key={label}>
          <b>{label}</b><span data-on={!!(v&2)}>{v&2?1:0}</span><span data-on={!!(v&1)}>{v&1}</span>
        </div>;
      })}
    </div>
    <ExploreOptions title="Accept any of" labels={['Both','Drawing','Timing']} active={which} choose={set}/>
    <ExploreOptions title="Require all of" labels={['Timing','Both','No bits']} active={need} choose={requireBits}/>
    <Readout label={maskText(mask)+(result.allow?' · prepare':' · skip')}>
      {result.overlaps?'Overlap passes. ':'No overlap. '}
      {result.required?'All required bits are present.':'A required bit is missing.'}
    </Readout>
  </>;
}
function ByteStrip({index,bytes}:{index:number;bytes:number}){
  const layout=drawingFields(bytes);
  return <div className="ev-payload">
    <small>{etwBytes(bytes+12)} · payload</small>
    <div aria-hidden="true" className="ev-cells">
      {layout.map((field,i)=><span key={field.name} style={{flex:field.size}} data-active={i===index}>
        {Array.from({length:field.size},(_,j)=>field.offset+j).map(offset=><span key={offset}/>)}
      </span>)}
    </div>
    {layout.map((field,i)=><div key={field.name} data-active={i===index}>
      <strong>{field.name}</strong><span>{etwBytes(field.size)}</span>
      <code>{field.size>1?field.offset+'–'+(field.offset+field.size-1):field.offset}</code>
    </div>)}
  </div>;
}
function Layout({chosen}:Chosen){
  const [sample,choose]=useState(0);
  const bytes=2**sample;
  const index=fields[chosen];
  const field=drawingFields(bytes)[index];
  return <>
    <ByteStrip index={index} bytes={bytes}/>
    <ExploreOptions title="Stage size in this template" labels={['1 byte','2 bytes','4 bytes']} active={sample} choose={choose}/>
    <Readout label={field.name+' · offset '+field.offset}>
      {field.name+' begins after '+etwBytes(field.offset)+'. The last byte is at offset '+(field.offset+field.size-1)+'. No automatic padding is inserted.'}
    </Readout>
  </>;
}
function Metadata({chosen}:Chosen){
  const [sample,select]=useState(0);
  const capacity=metaCapacity[chosen];
  const size=sample===0?640:sample===1?256:768;
  const fits=capacity>=size;
  return <>
    <div className="ev-measure">
      <small>Metadata required · {size} bytes</small>
      <div><span style={{width:size/768*100+'%'}}/></div>
      <small>Offered · {capacity} bytes</small>
      <div><span style={{width:capacity/768*100+'%'}} data-missing={!fits}/></div>
      <small>Event payload · 13 bytes</small>
      <div><span style={{width:13/768*100+'%'}}/></div>
    </div>
    <ExploreOptions title="Prepared description in bytes" labels={['640','256','768']} active={sample} choose={select}/>
    <Readout label={fits?'Use metadata':'Resize before reading'}>
      {fits?etwBytes(size)+' used, '+(capacity-size)+' spare.':etwBytes(size-capacity)+' short. Request '+etwBytes(size)+'.'} The thirteen payload bytes stay separate.
    </Readout>
  </>;
}
function Field({chosen}:Chosen){
  const [pick,choose]=useState(0);
  const index=fields[chosen];
  const field=drawingFields()[index],size=2**(pick+1);
  return <>
    <ByteStrip index={index} bytes={1}/>
    <ExploreOptions title="Space for a later value read" labels={['2 bytes','4 bytes','8 bytes']} active={pick} choose={choose}/>
    <Readout label={field.name+(size>=field.size?' fits':' needs more space')}>
      {etwBytes(field.size)+' required. '+(size>=field.size?etwBytes(size-field.size)+' spare.':etwBytes(field.size-size)+' short.')} The value is still unread.
    </Readout>
  </>;
}

export function EventFlowFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'levels':return <Levels chosen={chosen}/>;
      case 'bits':return <Bits chosen={chosen}/>;
      case 'layout':return <Layout chosen={chosen}/>;
      case 'metadata':return <Metadata chosen={chosen}/>;
      case 'field':return <Field chosen={chosen}/>;
    }
  }
  return <Probe summary={eventflowResult(picture)??''}>{panel()}</Probe>;
}
