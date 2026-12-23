import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { fabricResult, addressBytes, addresses, displays, filteredRecords, groupStates, monitorWidth, paths, resourceStates, response, wiring } from '../../domain/fabric-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/fabric-figures.css';

type Picture=Drawing<'fabric'>;
type Chosen={chosen:0|1|2};

function Dns({chosen}:Chosen){
  const [at,set]=useState<0|1|2>(chosen);
  const records=filteredRecords(at);
  const count=records.filter(Boolean).length;
  return <>
    <ExploreOptions title="Compare address families" labels={['Any','IPv4','IPv6']} active={at} choose={i=>set(i as 0|1|2)}/>
    <div className="figure-pair">{['A · IPv4','AAAA · IPv6'].map((label,i)=>
      <div key={label} data-active={records[i]}><small>{label}</small><b>{records[i]?'Returned':'Filtered'}</b></div>
    )}</div>
    <Readout label={count+' candidate'+(count>1?'s':'')+' · 0 connections'}>The hint filters two cached records. The caller still needs to choose an endpoint.</Readout>
  </>;
}

function Octets({chosen}:Chosen){
  const input=addresses[chosen];
  const bytes=addressBytes(chosen);
  const [at,set]=useState(3);
  const value=bytes[at];
  const binary=input[at]?.toString(2).padStart(8,'0');
  return <>
    <ExploreOptions title="Inspect an octet" labels={input.map(String)} active={at} choose={set}/>
    <div className="fabric-bits" aria-hidden="true">
      {binary?.split('').map((bit,i)=>({bit,power:binary.length-1-i})).map(({bit,power})=>
        <b key={power} data-on={bit==='1'} data-spill={power>=8}>{bit}</b>
      )}
    </div>
    <Readout label={input[at]+' · '+(value?'0x'+value:'Out of range')}>
      {binary} in base 2. {value?'Fits in eight bits.':'The extra bit prevents a valid address.'}
    </Readout>
  </>;
}

function Share({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const path=paths[at]??'';
  const unc=path.startsWith('\\\\');
  return <>
    <ExploreOptions title="Classify a name" labels={['Share','C drive','R drive']} active={at} choose={set}/>
    <code>{path}</code>
    <div className="figure-pair">
      <div data-active={unc}><small>UNC syntax</small><b>{unc?'Yes':'No'}</b></div>
      <div data-active={at!==1}><small>Sample location</small><b>{at===1?'Local':'Share'}</b></div>
    </div>
    <Readout label={['Server and share','Local drive','Mapped drive'][at]}>
      {at===2?'Mapping a letter to the share preserves drive-letter syntax.':'A path test only examines the characters.'}
    </Readout>
  </>;
}

function Web({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  const row=response[at];
  return <>
    <ExploreOptions title="Compare response handles" labels={response.map(r=>String(r.code))} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active><small>Header query</small><b>TRUE</b></div>
      <div data-active={at===0}><small>Response status</small><b>{row?.code}</b></div>
    </div>
    <Readout label={row?.message}>The numeric query succeeded. {['The resource was served.','The requested resource was missing.','The service was unavailable.'][at]}</Readout>
  </>;
}

function Ports({chosen}:Chosen){
  const [at,set]=useState<0|1|2>(chosen);
  const attached=wiring(at);
  return <>
    <ExploreOptions title="Change the classroom switch" labels={['Private','Internal','External']} active={at} choose={i=>set(i as 0|1|2)}/>
    <div className="fabric-ports">
      {['VM A','VM B','Host','Uplink'].map((name,i)=>
        <b key={name} data-on={attached[i]}>{name}</b>)}
    </div>
    <Readout label={attached.filter(Boolean).length+' attached ports'}>
      {attached[2]?'The host joins both VMs.':'Only the virtual machines are attached.'} {attached[3]?'A physical adapter connects this example to the outside.':'There is no physical uplink.'}
    </Readout>
  </>;
}

function Displays({chosen}:Chosen){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Compare the measurements" labels={displays} active={at} choose={set}/>
    <div className="fabric-displays">
      {['Primary','Second'].map((name,i)=><b key={name} data-on={at!==1||i===0}>
        {at?monitorWidth+' px':name}
      </b>)}
    </div>
    <Readout label={at?monitorWidth*at+' px':'2 monitors'}>
      {['Count the two display surfaces.','Measure only the left display.','Add the adjacent widths with no gap.'][at]}
    </Readout>
  </>;
}

function Condition({chosen}:Pick<Picture,'chosen'>){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Change resource B" labels={resourceStates} active={at} choose={set}/>
    <div className="figure-pair">
      <div data-active><small>Resource A</small><b>Online</b></div>
      <div data-active={at===0}><small>Resource B</small><b>{resourceStates[at]}</b></div>
    </div>
    <Readout label={'ClusterGroup'+groupStates[at]}>
      {['Both resources are online.','Exactly one resource is offline.','Resource B is in transition.','Resource B failed.'][at]}
    </Readout>
  </>;
}

export function FabricFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    if(scene==='condition')return <Condition chosen={chosen}/>;
    if(chosen===3)return null;
    switch(scene){
      case 'records':return <Dns chosen={chosen}/>;
      case 'address':return <Octets chosen={chosen}/>;
      case 'mapping':return <Share chosen={chosen}/>;
      case 'url':return <Web chosen={chosen}/>;
      case 'ports':return <Ports chosen={chosen}/>;
      case 'display':return <Displays chosen={chosen}/>;
    }
  }
  return <Probe summary={fabricResult(picture)??''}>{panel()}</Probe>;
}
