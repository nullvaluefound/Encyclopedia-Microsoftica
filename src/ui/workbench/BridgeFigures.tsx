import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { bridgeResult, operationStates, actions, libraries, names, obligation, rights, typeNames } from '../../domain/bridge-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import '../styles/bridge-figures.css';

type Picture=Drawing<'bridge'>;
type Chosen={chosen:0|1|2};

function Account({kind,chosen}:Chosen&{kind:'apartment'|'contract'}){
  const [stage,set]=useState(1);
  const apt=kind==='apartment';
  const {successful,added,total}=obligation(kind,chosen,stage);
  const attempt=apt?(chosen?'Try MTA':'Repeat STA'):names[chosen];
  const cleanup=apt?'CoUninitialize':'Release';
  const unit=apt?'initializations':'references';
  return <>
    <ExploreOptions title="Count what the caller holds" labels={['Before',attempt,'After cleanup']} active={stage} choose={set}/>
    <div className="bridge-hold">
      <b>Original · 1</b><b data-empty={!added}>{added?'Additional · 1':'No extra'}</b>
    </div>
    <Readout label={total+' outstanding '+(total===1?unit.slice(0,-1):unit)}>
      {!stage?'Keep the original obligation throughout this example.':
        !successful?'The request failed. Skip the extra '+cleanup+' call.':
        stage===1?'Success adds one obligation. Match this call with '+cleanup+'.':
        cleanup+' balanced the successful request.'}
    </Readout>
  </>;
}

function Rights({chosen}:Chosen){
  const [allowed,set]=useState(1);
  const {request,missing,granted,wanted,obtained,ok}=rights(chosen,allowed);
  return <>
    <ExploreOptions title="Change the fictional grant" labels={['None','View','Annotate','Both']} active={allowed} choose={set}/>
    <div className="figure-facts">
      {['View','Annotate'].map((label,i)=>{
        const mask=1<<i;
        return <div key={label} data-active={!!(request&mask)}><span>{label}</span>
          <b>{granted&mask?'Granted':missing&mask?'Missing':'Unrequested'}</b></div>;
      })}
    </div>
    <Readout label={obtained+' of '+wanted+' · '+(ok?'Allowed':'Denied')}>
      Request {request} AND grant {allowed} = {granted}. All requested bits must survive.
    </Readout>
  </>;
}

function Availability({chosen,mapping=false}:Chosen&{mapping?:boolean}){
  const [at,set]=useState<number>(chosen);
  const list=mapping?libraries:typeNames;
  const items=mapping?['Name','In memory','Handle']:['Type','Catalog','Branch'];
  return <>
    <ExploreOptions title={mapping?'Look up a module':'Look up a type'} labels={mapping?list:['Uri','ExtraTool']} active={at} choose={set}/>
    <div className="figure-facts">{list.map((name,i)=>
      <div key={name} data-active={i===at}><span>{name}</span><b>{i?'Absent':mapping?'Mapped':'Present'}</b></div>
    )}</div>
    <Rail items={items} active={at?1:2}/>
    <Readout label={mapping?(at?'NULL':'Borrowed handle'):(at?'Fallback':'Feature')}>
      {mapping?'The lookup leaves the existing module at one reference.':
        at?'Choose the alternate path when the extension is absent.':'The catalog includes this type.'}
    </Readout>
  </>;
}

function Operation({chosen}:Pick<Picture,'chosen'>){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Compare prepared operations" labels={operationStates} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active><small>Getter</small><b>S_OK</b></div>
      <div data-active={at===1}><small>Operation</small><b>{operationStates[at]}</b></div>
    </div>
    <Readout label={operationStates[at]+' · '+actions[at]}>
      The getter succeeds in all four cases. Only Completed selects the successful result path.
    </Readout>
  </>;
}

export function BridgeFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    if(scene==='operation')return <Operation chosen={chosen}/>;
    if(chosen===3)return null;
    switch(scene){
      case 'apartment':return <Account kind="apartment" chosen={chosen}/>;
      case 'contract':return <Account kind="contract" chosen={chosen}/>;
      case 'rights':return <Rights chosen={chosen}/>;
      case 'mapping':return <Availability mapping chosen={chosen}/>;
      case 'types':return <Availability chosen={chosen}/>;
    }
  }
  return <Probe summary={bridgeResult(picture)??''}>{panel()}</Probe>;
}
