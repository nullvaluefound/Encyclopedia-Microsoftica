import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { subsystemResult, distros, lookup, switches, rules, roots, drivePath, environment, capacities, slotValue } from '../../domain/subsystem-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/subsystem-figures.css';

type Picture=Drawing<'subsystem'>;
type Chosen={chosen:0|1|2};
function Registration({chosen}:Chosen){
  const name=lookup[chosen];
  const [field,select]=useState(0);
  const entry=distros.find(d=>d.name===name);
  return <>
    <div className="wsl-mini" data-field={field}>
      {lookup.map(item=>{
        const candidate=distros.find(d=>d.name===item);
        return <div key={item} data-current={item===name}>
          <b>{item}</b><span>{candidate?'TRUE':'FALSE'}</span><span>{candidate?.session??'—'}</span>
        </div>;
      })}
    </div>
    <ExploreOptions title="Inspect a column" labels={['Registration','Activity']} active={field} choose={select}/>
    <Readout label={name}>{field===0?(entry?'Registered even when stopped.':'No registration for that name.'):
      (entry?'Sample state · '+entry.session+'. The Boolean alone cannot reveal activity.':'No matching distribution to report.')}</Readout>
  </>;
}

function Generation({chosen}:Chosen){
  const [bit,select]=useState(0);
  const {name,version,bits}=distros[chosen];
  const enabled=(index:number)=>(bits & 2**index)!==0;
  return <>
    <div className="wsl-guest" data-vm={version===2}>
      <span>{name} · WSL {version}</span>
      <b>{version===2?'Managed VM · Linux kernel':'Earlier architecture · no WSL 2 VM'}</b>
      <small>Windows host</small>
    </div>
    <ExploreOptions title={'Inspect flag bits · '+bits} labels={switches.map((_,i)=>(2**i)+' · '+(enabled(i)?'set':'clear'))}
      active={bit} choose={select}/>
    <Readout label={switches[bit]}>{enabled(bit)?'Enabled':'Disabled'} for {name} in this example.</Readout>
  </>;
}

function Scope({chosen}:Chosen){
  const {file,setting,names}=rules[chosen];
  const [i,select]=useState<number>(chosen===2?2:0);
  const distro=distros[i]??distros[0];
  const reaches=(name:string)=>names.some(entry=>entry===name);
  return <>
    <div className="wsl-scope">
      <b>{file} · {setting}</b>
      <div>{distros.map(d=><span key={d.name} data-on={reaches(d.name)} data-focus={d.name===distro.name}>
        {d.name}<small>WSL {d.version}</small><small>{reaches(d.name)?'Affected':'Outside'}</small>
      </span>)}</div>
    </div>
    <ExploreOptions title="Check the impact" labels={distros.map(d=>d.name)} active={i} choose={select}/>
    <Readout label={distro.name}>{reaches(distro.name)?(chosen===0?'Uses the shared guest processor setting.':'Uses this distribution’s own file.'):
      chosen===0?'WSL 1 is outside the guest setting.':'This setting belongs to '+names[0]+'.'}</Readout>
  </>;
}

function Mount({chosen}:Chosen){
  const [part,select]=useState(0);
  const root=roots[chosen];
  const windows=['C:\\','C:\\Atlas','C:\\Atlas\\art.txt'];
  return <>
    <div className="wsl-path">
      <small>Fixed drive</small><code>{windows[part]}</code>
      <small>{root?'Mounted via DrvFs':'Automount disabled'}</small><code>{drivePath(root,part)}</code>
    </div>
    <ExploreOptions title="Trace the same component" labels={['Drive','Folder','File']} active={part} choose={select}/>
    <Readout label={root?'Mount root · '+root:'No automatic mount'}>{root?
      ['The drive letter follows the root.','Atlas is a folder on the same drive.','The Linux path still refers to the Windows file.'][part]:
      'The Windows '+['drive','folder','file'][part]+' remains in place.'}</Readout>
  </>;
}

function Environment({chosen}:Chosen){
  const capacity=capacities[chosen];
  const [at,inspect]=useState(9);
  return <>
    <div className="env-cells" aria-hidden="true">{Array.from({length:12},(_,i)=>i).map(i=>{
      const active=i<capacity;
      const fits=capacity>environment.length;
      return <span key={'slot-'+String(i)} data-on={active} data-focus={i===at}>
        {active?fits?(environment[i]??(i===environment.length?'∅':'·')):'?':'–'}
      </span>;
    })}</div>
    <label>Inspect slot · {at+1} of 12
      <input type="range" aria-label="Environment slot" min="1" max="12" value={at+1} onChange={e=>inspect(+e.target.value-1)}/>
    </label>
    <ExploreOptions title="Jump to slot" active={[0,9,11].indexOf(at)} labels={['First','Tenth','Last']} choose={i=>inspect([0,9,11][i]??0)}/>
    <Readout label={'Slot '+(at+1)}>{slotValue(capacity,at)}</Readout>
  </>;
}

export function SubsystemFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'registered':return <Registration chosen={chosen}/>;
      case 'version':return <Generation chosen={chosen}/>;
      case 'scope':return <Scope chosen={chosen}/>;
      case 'mount':return <Mount chosen={chosen}/>;
      case 'environment':return <Environment chosen={chosen}/>;
    }
  }
  return <Probe summary={subsystemResult(picture)??''}>{panel()}</Probe>;
}
