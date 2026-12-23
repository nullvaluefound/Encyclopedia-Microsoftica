import { useState } from 'react';
import { Icon } from './Icon';
import type { Drawing } from '../../domain/illustration.ts';
import { shellinfoResult, fileLabels, flagSets, flags, indexOrder, mockItems, propertyNames, propertyValue, readName, requests } from '../../domain/shellinfo-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import '../styles/shellinfo-figures.css';

type Picture=Drawing<'shellinfo'>;
type Chosen={chosen:0|1|2};
function Picker({chosen}:Chosen){
  const [at,set]=useState(0);
  const index=indexOrder[chosen];
  const count=3-at;
  return <>
    <div className="item-files">
      {fileLabels.map((label,i)=><div key={label} data-index={i===index} data-have={i<count}>
        <span>{i}</span><Icon name={i<count?'note':'close'} size={15}/><b>{i<count?label:'No item'}</b>
        <small>{i===index?'Chosen':''}</small>
      </div>)}
    </div>
    <ExploreOptions title="Change the selection count" labels={['3 items','2 items','1 item']} active={at} choose={set}/>
    <Readout label={index<count?fileLabels[index]:'Skip the lookup'}>
      {'Index '+index+(index<count?' is below the count of ':' must be smaller than ')+count+'. '}
      {index<count?'The host can request this item.':'The host leaves this slot unread.'}
    </Readout>
  </>;
}
function Attributes({chosen}:Chosen){
  const [kind,set]=useState(0);
  const item=mockItems[kind]??mockItems[0];
  const mask=flagSets[chosen];
  const result=flags(item,mask);
  return <>
    <ExploreOptions title="Query a Shell item" labels={['Collection','Directory','File']} active={kind} choose={set}/>
    <div className="item-properties">
      <small><Icon name={item.folder?'folder':'note'} size={16}/>{item.name} · {mask.label}</small>
      {(['folder','file'] as const).map(bit=><div key={bit}>
        <span>{bit==='folder'?'Folder':'File system'}</span>
        <b data-state={!mask[bit]?'off':item[bit]?'yes':'no'}>{!mask[bit]?'Unknown':item[bit]?'Set':'Clear'}</b>
      </div>)}
    </div>
    <Readout label={(result.exact?'S_OK':'S_FALSE')+' · '+result.summary}>
      {chosen===0?'Both flags were queried. An exact match needs both.':'Unknown means the request left that bit out. Its value cannot be inferred.'}
    </Readout>
  </>;
}
function Forms({chosen}:Chosen){
  const request=requests[chosen];
  const [at,set]=useState(request.path?0:1);
  const output=readName(request.item,at===0);
  const valid=at===1||request.item.file;
  return <>
    <div className="item-identity">
      <span><Icon name={request.item.folder?'folder':'note'} size={25}/></span>
      <div><b>{request.item.name}</b><small>{request.item.kind} · {request.item.file?'File system':'Virtual'}</small></div>
    </div>
    <ExploreOptions title="Name form" labels={['File path','Display name']} active={at} choose={set}/>
    <Rail items={valid?['Request','Copy text','Free name']:['Request','Failed']} active={valid?2:1}/>
    <Readout label={output}>{valid?'The host copies the text and calls CoTaskMemFree on the allocated name.':'The call failed. There is no usable path to copy. Try a display name.'}</Readout>
  </>;
}
function Keys({chosen}:Chosen){
  const [order,choose]=useState(0);
  const index=indexOrder[chosen];
  const keys=[...propertyNames.slice(order),...propertyNames.slice(0,order)];
  return <>
    <div className="item-files">
      {keys.map((key,i)=><div key={key} data-index={i===index} data-have="true">
        <span>{i}</span><b>{key}</b>
      </div>)}
    </div>
    <ExploreOptions title="First key in the sample order" labels={['File name','Size','Title']} active={order} choose={choose}/>
    <Readout label={'Index '+index+' · '+keys[index]}>The index is fixed. The property it identifies depends on which keys the store exposes and in what order.</Readout>
  </>;
}
function Values({chosen}:Chosen){
  const [empty,select]=useState(0);
  const [key,choose]=useState<number>(chosen);
  const value=propertyValue(key===0?0:key===1?1:2,empty===1);
  return <>
    <ExploreOptions title="Ask for another key" labels={['Size','Title','Kind']} active={key} choose={choose}/>
    <div className="item-properties">
      <small><Icon name="note" size={16}/>{value.key}</small>
      <div><span>Status</span><b data-state="yes">S_OK</b></div>
      <div><span>Type</span><b data-state={key===2?'no':'yes'}>{value.type}</b></div>
      <div><span>Value</span><b>{value.text}</b></div>
    </div>
    <ExploreOptions title="Sample file" labels={['1,536 bytes','Zero bytes']} active={empty} choose={select}/>
    <Readout label={value.type+' · '+value.text}>
      {key===0?'A size of zero is still a numeric value.':key===1?'The title is a string independent of the file size.':'The property is absent from this store, even when the file has zero bytes.'}
    </Readout>
  </>;
}

export function ShellItemFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'array':return <Picker chosen={chosen}/>;
      case 'attributes':return <Attributes chosen={chosen}/>;
      case 'forms':return <Forms chosen={chosen}/>;
      case 'keys':return <Keys chosen={chosen}/>;
      case 'values':return <Values chosen={chosen}/>;
    }
  }
  return <Probe summary={shellinfoResult(picture)??''}>{panel()}</Probe>;
}
