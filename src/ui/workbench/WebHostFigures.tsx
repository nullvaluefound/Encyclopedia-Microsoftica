import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { webhostResult, bindings, apps, folders, prefix, queueState } from '../../domain/webhost-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/webhost-figures.css';

type Picture=Drawing<'webhost'>;
type Chosen={chosen:0|1|2};
function Bindings({chosen}:Chosen){
  const [at,select]=useState(0);
  const record=bindings[chosen];
  const labels=['Protocol','Host name','Port'];
  const values=[record.protocol,record.host,record.port];
  const peers=bindings.filter(item=>[item.protocol,item.host,item.port][at]===values[at]).map(item=>item.owner+' '+item.protocol.toUpperCase());
  return <>
    <div className="figure-facts">{labels.map((label,i)=>
      <div key={label} data-active={at===i}><span>{label}</span><b>{values[i]}</b></div>
    )}</div>
    <ExploreOptions title="Match bindings by field" labels={labels} active={at} choose={select}/>
    <Readout label={peers.length===1?'One matching binding':'Two matching bindings'}>
      {peers.join(' and ')}. {at===0?'The snippet reads this field.':'This field comes from the sample binding information.'}
    </Readout>
  </>;
}

function Applications({chosen}:Chosen){
  const [at,select]=useState(0);
  const app=apps[chosen];
  const leaf='index.html';
  return <>
    <div className="webhost-url"><span data-on={at===0}>library.example</span><span data-on={at===1}>{prefix(app.path)||'∅'}</span><span data-on={at===2}>/{leaf}</span></div>
    <ExploreOptions title="Inspect the address" labels={['Host','App prefix','Page']} active={at} choose={select}/>
    <Readout label={'https://library.example'+prefix(app.path)+'/'+leaf}>
      {at===0?'All three applications use the Library host.':at===2?'All three examples end in the same file name.':app.path==='/'?'The root app contributes no named segment (∅). Use one slash before the leaf.':'The app contributes '+app.path+' between the host and the page.'}
    </Readout>
  </>;
}

function Folders({chosen}:Chosen){
  const [at,select]=useState(0);
  const dir=folders[chosen],path='/books'+prefix(dir.path);
  return <>
    <div className="figure-pair">
      <div data-active={at===0}><small>URL prefix</small><b>{path}</b></div>
      <div data-active={at===1}><small>Folder label</small><b>{dir.target}</b></div>
    </div>
    <ExploreOptions title="Follow the mapping" labels={['Public address','Stored content']} active={at} choose={select}/>
    <Readout label={at===0?path+'/page.html':dir.target+' › page.html'}>
      {at===0?'The URL uses the application prefix and any virtual directory segment.':'The sample locates page.html inside '+dir.target+'. The folder label stays out of this URL.'}
    </Readout>
  </>;
}

function Pools({chosen}:Chosen){
  const [at,select]=useState(0);
  const app=apps[chosen];
  const pool=at===0?app.pool:app.pool===apps[0].pool?apps[2].pool:apps[0].pool;
  const members=apps.filter(item=>item.pool===pool);
  return <>
    <div className="figure-facts">{apps.map(item=>
      <div key={item.path} data-active={members.includes(item)}><span>{item.path}{item===app?' · selected':''}</span><b>{item.pool}</b></div>
    )}</div>
    <ExploreOptions title={'Compare with '+app.path} labels={['Same pool','Other pool']} active={at} choose={select}/>
    <Readout label={pool+' · '+(members.length===1?'One app':'Two apps')}>
      {members.map(item=>item.path==='/'?'The root app':item.path).join(' and ')} {members.length===1?'uses':'use'} {pool} in the sample site.
    </Readout>
  </>;
}

function Queue({chosen}:Chosen){
  const [added,select]=useState(0);
  const {held,waiting,limit,free,excess}=queueState(chosen,added);
  return <>
    <div className="webhost-queue" aria-hidden="true">{Array.from({length:limit},(_,i)=>i+1).map(slot=>
      <span key={slot} data-state={slot<=waiting?'occupied':slot<=held?'added':'free'}>{slot<=waiting?slot:slot<=held?'+':'·'}</span>
    )}</div>
    <label>New arrivals without departures · {added}
      <input type="range" aria-label="New arrivals" min={0} max={8} step={1} value={added} onChange={e=>select(e.currentTarget.valueAsNumber)}/>
    </label>
    <Readout label={held+' of '+limit+' waiting · '+free+' free'}>
      {waiting} already waiting. {held-waiting} added. {excess} rejected in this example. The configured limit remains {limit}.
    </Readout>
  </>;
}

export function WebHostFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'bindings':return <Bindings chosen={chosen}/>;
      case 'apps':return <Applications chosen={chosen}/>;
      case 'folders':return <Folders chosen={chosen}/>;
      case 'pools':return <Pools chosen={chosen}/>;
      case 'queue':return <Queue chosen={chosen}/>;
    }
  }
  return <Probe summary={webhostResult(picture)??''}>{panel()}</Probe>;
}
