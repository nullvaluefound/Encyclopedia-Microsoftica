import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { manifestResult, packageNames, versions, word, packed, processors, editions, family, applications } from '../../domain/manifest-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/manifest-figures.css';

type Picture=Drawing<'manifest'>;
type Chosen={chosen:0|1|2};

function Names({chosen}:Chosen){
  const [key,select]=useState(0);
  const item=packageNames[chosen],first=packageNames[0];
  const matches=key===0?item.name===first.name:item.title===first.title;
  return <>
    <div className="figure-pair">
      <div data-active={key===0}><small>Identity Name</small><b>{item.name}</b></div>
      <div data-active={key===1}><small>Display title</small><b>{item.title}</b></div>
    </div>
    <ExploreOptions title="Compare with Original" labels={['Technical name','Displayed title']} active={key} choose={select}/>
    <Readout label={matches?'Same as Original':'Different from Original'}>
      {key===0?'GetName supplies this value. Original returns '+first.name+'.':'The sample UI supplies this value. Original displays '+first.title+'.'}
    </Readout>
  </>;
}
const words=['Major','Minor','Build','Revision'];
function Version({chosen}:Chosen){
  const [index,choose]=useState(2);
  const parts=versions[chosen];
  const shift=(3-index)*16;
  const value=Number((packed(parts)>>BigInt(shift))&65535n);
  return <>
    <div className="package-words">{parts.map((part,i)=>
      <div key={words[i]} data-at={i===index}><small>{words[i]}</small><b>{word(part)}</b><span>{part}</span></div>
    )}</div>
    <ExploreOptions title="Select a 16-bit word" labels={words} active={index} choose={choose}/>
    <Readout label={words[index]+' · bits '+(shift+15)+'–'+shift}>
      0x{word(value)} = {value} in decimal. Dotted version {parts.join('.')}.
    </Readout>
  </>;
}
function Target({chosen}:Chosen){
  const [host,setHost]=useState(0);
  const item=processors[chosen];
  return <>
    <div className="figure-pair">
      <div><small>{item.contents} · Attribute</small><b>{item.declaration}</b></div>
      <div data-active={true}><small>API category</small><b>{item.target}</b></div>
    </div>
    <ExploreOptions title="Imagine a different reader" labels={['Read on x64','Read on ARM64']} active={host} choose={setHost}/>
    <Readout label={(host===0?'x64':'ARM64')+' reader · '+item.target+' package'}>
      The reader is examining the manifest. {chosen===2?'The absent attribute yields neutral.':'The declared processor stays the same across both readers.'}
    </Readout>
  </>;
}

function Family({chosen}:Chosen){
  const [at,select]=useState(0);
  const entry=editions[chosen];
  const fields=['Name','Publisher ID','Version','Processor'];
  const values=[entry.name,entry.publisher,entry.version,entry.cpu];
  return <>
    <div className="package-fields">{fields.map((field,i)=>
      <div key={field} data-at={at===i}><span>{field}</span><b>{values[i]}</b><small>{i<2?'Included':'Omitted'}</small></div>
    )}</div>
    <ExploreOptions title="Trace a field into the family" labels={fields} active={at} choose={select}/>
    <Readout label={fields[at]+(at<2?' · Included':' · Omitted')}>
      {at<2?'Contributes to the family reference.':'This field may differ within a family.'} <code>{family(chosen)}</code>
    </Readout>
  </>;
}

function App({chosen}:Chosen){
  const [at,select]=useState(0);
  const app=applications[chosen];
  const ref=applications[0];
  const same=at===0?app.family===ref.family:app.id===ref.id;
  return <>
    <div className="package-id">
      <code data-at={at===0}>{app.family}</code><b>!</b><code data-at={at===1}>{app.id}</code>
    </div>
    <ExploreOptions title="Compare with Editor" labels={['Family prefix','App suffix']} active={at} choose={select}/>
    <Readout label={(at===0?'Family':'Local Id')+(same?' matches':' differs')}>
      {at===0?'The first family is '+ref.family+'.':'The first package-relative Id is '+ref.id+'.'} The two parts together identify the packaged application.
    </Readout>
  </>;
}

export function ManifestFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'names':return <Names chosen={chosen}/>;
      case 'version':return <Version chosen={chosen}/>;
      case 'target':return <Target chosen={chosen}/>;
      case 'family':return <Family chosen={chosen}/>;
      case 'app':return <App chosen={chosen}/>;
    }
  }
  return <Probe summary={manifestResult(picture)??''}>{panel()}</Probe>;
}
