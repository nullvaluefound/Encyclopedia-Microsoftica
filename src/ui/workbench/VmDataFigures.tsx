import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {beats,cpus,properties,ram,runtime,vmdataResult,vmStates} from '../../domain/vmdata-model.ts';
import {ExploreOptions,Probe,Rail,Readout} from './FigureControls';
import '../styles/vmdata-figures.css';

type Picture=Drawing<'vmdata'>;

function Panels({picture}:{picture:Picture}){
  const {chosen,scene}=picture;
  const [at,set]=useState(0);
  const main=vmdataResult(picture);
  if(scene==='state'){
    const index=at?at-1:chosen;
    const entry=vmStates[index]??vmStates[chosen];
    return <>
      <Rail items={vmStates.map(r=>r.code+' · '+r.name)} active={index}/>
      <ExploreOptions title="Compare observations" labels={['Selected','First','During','After']} active={at} choose={set}/>
      <Readout label={at?'Sample '+(index+1)+' · '+entry.name:main}>
        {['The VM is running. This field cannot confirm guest contact.',
          'Shutdown is in progress. The guest is moving toward the disabled state.',
          'Code 3 confirms that the VM is off at this observation.'][index]}
      </Readout>
    </>;
  }
  if(scene==='heartbeat'){
    const beat=beats[chosen];
    return <>
      <div className="hv-links"><b>Host</b><span data-ok={beat.code===2}>{beat.name}</span><b>Guest</b></div>
      <ExploreOptions title="Read the record" labels={['Heartbeat','VM state','Application']} active={at} choose={set}/>
      <Readout label={[main,'2 · Running','Health unknown'][at]}>
        {at===0?'This observation describes contact with the heartbeat service.':at===1?
          'The VM is running in every example, including the one with lost contact.':
          'The summary fields shown here do not establish the health of an individual program.'}
      </Readout>
    </>;
  }
  const isCpu=scene==='cpu',memory=scene==='ram';
  const values=isCpu?cpus:memory?ram:runtime;
  const labels=properties[scene];
  const showingSnapshot=!isCpu&&!memory&&at;
  const display=isCpu&&at?[cpus[0]+' CPUs',cpus[1]/1000+'%',cpus[2]/1000+'%']:
    memory?ram.map(v=>at?v/1024+' GiB':v+' MiB'):
      isCpu?cpus.map(String):showingSnapshot?[String(runtime[0]),'N/A','N/A']:[String(runtime[0]),runtime[1]+'%',runtime[2]+' MB'];
  const head=memory?at?ram[chosen]/1024+' GiB':main:isCpu?
    at?'Interpreted · '+display[chosen]:main:at?chosen?'Unavailable for snapshot':'Snapshot · 4 processors':main;
  const note=memory?at?'Divide the number of MiB by 1024 to express the setting in GiB.':
    'These settings describe the minimum, startup and maximum for this VM.':
    isCpu?chosen?'Divide the allocation value by 1000 to obtain a percentage.':'The processor quantity is a count in both views.':
    showingSnapshot&&chosen?'A live usage observation does not apply to a VM snapshot. An unavailable value is different from zero.':
    chosen?'The live summary reports usage at the time of the sample.':'Both records can report a virtual processor count.';
  return <>
    <div className="hv-metrics">
      {labels.map((label,i)=><div key={label} data-on={i===chosen}>
        <span>{label}</span><b>{display[i]}</b>
        {memory&&<meter min={0} max={ram[2]} aria-label={label+' in MiB'} value={values[i]}/>}
      </div>)}
    </div>
    <ExploreOptions title={isCpu?'Read the units':memory?'Display units':'Compare record types'} active={at} choose={set}
      labels={isCpu?['Raw fields','Interpreted']:memory?['MiB','GiB']:['Running VM','Snapshot']}/>
    <Readout label={head}>{note}</Readout>
  </>;
}

export function VmDataFigure({picture}:{picture:Picture}){
  return <div className="vmdata-figure">
    <Probe summary={vmdataResult(picture)}>
      <b>Classroom VM · {({state:'EnabledState',cpu:'Processors',ram:'Dynamic memory',summary:'Summary',heartbeat:'Guest contact'})[picture.scene]}</b>
      <Panels picture={picture}/>
    </Probe>
  </div>;
}
