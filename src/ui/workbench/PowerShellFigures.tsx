import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { psviewResult, inputTypes, sampleTypes, sampleValues, psBatches, noteNames, noteValues } from '../../domain/psview-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/psview-figures.css';

type Picture=Drawing<'psview'>;
type Chosen={chosen:0|1|2};
function Wrap({chosen}:Chosen){
  const [twice,set]=useState(0);
  const reused=chosen===2;
  const item=chosen===0?'Atlas':'42';
  const prebuilt='Wrapper P1';
  return <>
    <div className="powershell-flow">
      <div><span>Input</span><b>{reused?prebuilt:inputTypes[chosen]+' · '+item}</b></div>
      <div><span>First view</span><b>{reused?prebuilt:'Wrapper P2'}</b></div>
      {!!twice&&<div><span>Next view</span><b>{reused?prebuilt:'Wrapper P2'}</b></div>}
    </div>
    <ExploreOptions title="Pass the returned view back in" labels={['Once','Twice']} active={twice} choose={set}/>
    <Readout label={twice||reused?'Reuse wrapper':'Create wrapper'}>
      {twice?'The second input is the previous PSObject. The method returns the same reference.':
        reused?'P1 already provides the view. The wrapper remains the same.':
          'An ordinary value enters. The illustrated host assigns the label P2 to its new wrapper.'}
    </Readout>
  </>;
}

function Base({chosen}:Chosen){
  const [plain,set]=useState(0);
  const index=([1,0,2] as const)[chosen];
  return <>
    <div className="powershell-view" data-under={!!plain}>
      {!plain&&<div><b>PSObject</b><small>{['Unit · pages','Kind · title','Field · published'][chosen]}</small></div>}
      <div><b>{sampleTypes[index]}</b><span>{sampleValues[index]}</span></div>
    </div>
    <ExploreOptions title="Object view" labels={['Extended','Base']} active={plain} choose={set}/>
    <Readout label={sampleTypes[index]+' · '+sampleValues[index]}>
      {plain?'The underlying type and value remain. The added note belongs to the PSObject view.':
        'The wrapper adds context through a note property without changing the base value.'}
    </Readout>
  </>;
}

function Find({chosen}:Chosen){
  const [price,change]=useState(0);
  const present=chosen!==2||price!==0;
  const value=chosen===2?(price===2?'18':'null'):noteValues[chosen];
  return <>
    <div className="powershell-flow">
      {noteNames.map((name,index)=><div key={name} data-selected={chosen===index}>
        <span>{chosen===index?'→ ':''}{name}</span><b>
          {index===2?['Absent','null','18'][price]:noteValues[index]}
        </b>
      </div>)}
    </div>
    <ExploreOptions title="Price property" labels={['Missing','Null value','18']} active={price} choose={change}/>
    <Readout label={noteNames[chosen]+(present?' found':' absent')}>
      {present?'The member exists. Its stored value is '+value+'.':'There is no matching member. Skip the value read.'}
    </Readout>
  </>;
}
function Bucket({title,items}:{title:string;items:readonly string[]}){
  return <div className="powershell-bucket">
    <span>{title} · {items.length}</span>
    <div>{items.length?items.map(item=><b key={item}>{item}</b>):<small>Empty</small>}</div>
  </div>;
}
function Count({chosen}:Chosen){
  const [index,move]=useState<number>(chosen);
  const waiting=psBatches[index]??[];
  const earlier=index===0?[]:psBatches[0];
  return <>
    <Bucket title="Buffer" items={waiting}/><Bucket title="Consumed" items={earlier}/>
    <ExploreOptions title="Host checkpoint" labels={['Before','Drained','Later']} active={index} choose={move}/>
    <Readout label={'Count '+waiting.length+' · produced '+(waiting.length+earlier.length)}>
      {['A and B are waiting. Reading Count leaves them there.','The reader has A and B. Empty does not imply completion.','C is now in the buffer. Two earlier results belong to the reader.'][index]}
    </Readout>
  </>;
}
function Drain({chosen}:Chosen){
  const initial=psBatches[chosen];
  const next=chosen===2?'D':'C';
  const [state,set]=useState({sent:false,again:false});
  const remaining=state.sent&&!state.again?[next]:[];
  const taken=state.sent&&state.again?[next]:[];
  return <>
    <Bucket title="First batch" items={initial}/>
    <Bucket title="Buffer" items={remaining}/>
    {state.again&&<Bucket title="Second batch" items={taken}/>}
    <div className="powershell-actions">
      <button type="button" onClick={()=>set({sent:true,again:false})} disabled={state.sent||state.again}>Add {next}</button>
      <button type="button" onClick={()=>set({...state,again:true})} disabled={state.again}>Read again</button>
      <button type="button" onClick={()=>set({sent:false,again:false})}>Start over</button>
    </div>
    <Readout label={state.again?'Second read · '+taken.length+' returned':'Buffer count · '+remaining.length}>
      {state.again?(state.sent?'Only the later item reaches the second batch.':'The next read returns an empty collection immediately. Start over to test a later arrival.'):
        state.sent?'The new object waits in the buffer. The first returned collection stays unchanged.':
          'The first read just cleared the buffer. Try another read before or after the next arrival.'}
    </Readout>
  </>;
}

export function PowerShellFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'wrap':return <Wrap chosen={chosen}/>;
      case 'base':return <Base chosen={chosen}/>;
      case 'find':return <Find chosen={chosen}/>;
      case 'count':return <Count chosen={chosen}/>;
      case 'drain':return <Drain chosen={chosen}/>;
    }
  }
  return <Probe summary={psviewResult(picture)??''}>{panel()}</Probe>;
}
