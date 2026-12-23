import { useState } from 'react';
import { capacity,counts,driverioResult,minimum,requests,stack } from '../../domain/driverio-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import {Icon} from './Icon';
import '../styles/driverio-figures.css';

type Picture=Drawing<'driverio'>;

function Stack({chosen,scene}:Picture){
  const [mode,set]=useState(scene==='lower'?1:0);
  const target=mode===2?stack.length-1:chosen+mode;
  const to=stack[target];
  const origin=stack[chosen];
  return <>
    <div className="df-stack">
      {stack.map(({driver,role},i)=><div key={role}>
        <b data-origin={chosen===i}>{driver}{chosen===i&&<small>Start</small>}</b>
        <Icon name="arrow" size={18}/>
        <span data-found={i===target}>{role}{target===i&&<small>Result</small>}</span>
      </div>)}
    </div>
    <ExploreOptions title="Compare device lookups" labels={['Own','Next lower','Physical']} active={mode} choose={set}/>
    <Readout label={origin.role+' → '+(to?.role??'NULL')}>
      {!mode?'The associated device object belongs to the '+origin.driver+'.':
        mode===2?'The physical device method identifies the PDO in this Plug and Play stack.':
        !to?'The PDO is already at the base. It has no lower device object.':
        'One step from the '+origin.driver+' reaches the '+to.driver+'.'}
    </Readout>
  </>;
}

function Fields({chosen}:Picture){
  const {tag,input,output}=requests[chosen];
  const [side,set]=useState(input?0:1);
  const count=side?output:input;
  const member=tag==='DeviceControl'?'DeviceIoControl.'+(side?'Output':'Input')+'BufferLength':tag+'.Length';
  return <>
    <span>WdfRequestType{tag}</span>
    <div className="df-direction">
      <span>Caller</span>
      <div data-in={side===0}>
        <b>{count} bytes</b>
        {count?<svg aria-hidden="true" viewBox="0 0 60 20"><path d="M2 10H56M47 2L56 10L47 18"/></svg>:<small>No data</small>}
      </div>
      <span>Device</span>
    </div>
    <div className="figure-pair">
      <div data-active={!side}><b>Input</b><span>{input} B</span></div>
      <div data-active={!!side}><b>Output</b><span>{output} B</span></div>
    </div>
    <ExploreOptions title="Inspect a data direction" labels={['Caller sends','Caller receives']} active={side} choose={set}/>
    <Readout label={count?'Parameters.'+member:'No '+(side?'output':'input')+' payload'}>
      {!count?'The sample has no data bytes moving this way.':
        count+' bytes of '+(side?'space for a result.':'data from the caller.')}
    </Readout>
  </>;
}

function BufferView({scene,chosen}:Picture){
  const [phase,set]=useState(1);
  const completion=scene==='complete';
  const n=completion?counts[chosen]:minimum[chosen];
  const extra=capacity-n;
  const digits=Array.from({length:phase?Math.max(capacity,n):capacity},(_,i)=>i+1);
  const result=completion?n+' of '+capacity+' bytes returned':
    extra<0?'Short by '+(-extra)+' B':extra===0?'Exact fit':extra+' B beyond minimum';
  return <>
    <div className="df-buffer">
      <b>{phase?(completion?'Returned data':'Required space'):'Available space'}</b>
      <div aria-hidden="true">{digits.map(num=><span key={num}
        data-part={!phase?'used':num>capacity?'missing':num<=n?'used':'spare'}>{num}</span>)}</div>
      <small>{!phase?'Positions 1–12':extra<0?'Positions 13–16 do not exist in this buffer.':
        'Positions 1–'+n+(completion?' belong to the result.':' meet the minimum.')}</small>
    </div>
    <ExploreOptions title="Inspect the read buffer" labels={['Capacity',completion?'Returned':'Required']} active={phase} choose={set}/>
    <Readout label={phase?result:capacity+' B available'}>
      {!phase?'Buffer size alone cannot reveal how many bytes arrive.':
        completion?'Status is successful. Information is '+n+'. '+extra+' bytes remain unused.':
        extra<0?'The size check fails. Do not use the length output.':'The method reports a capacity of 12 bytes on success.'}
    </Readout>
  </>;
}

export function DriverIOFigure({picture}:{picture:Picture}){
  const Scene=picture.scene==='fields'?Fields:picture.scene==='buffer'||picture.scene==='complete'?BufferView:Stack;
  return <div className="driverio-figure"><Probe summary={driverioResult(picture)}>
    <Scene {...picture}/>
  </Probe></div>;
}
