import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { clockUnits, drives, logStats, machineViews, reports, systemResult, updates } from '../../domain/system-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import { Icon } from './Icon';
import '../styles/system-figures.css';

type Picture=Drawing<'system'>;
type Choice={chosen:Picture['chosen']};

function Drive({chosen}:Choice){
  const [at,inspect]=useState<number>(chosen);
  const item=drives[at];
  return <>
    <div className="sys-drive">
      {drives.map((drive,i)=><button type="button" key={drive.letter} aria-pressed={i===at}
        onClick={()=>inspect(i)}>
        <svg viewBox="0 0 72 44" aria-hidden="true" stroke="currentColor" fill="none" strokeWidth="1.8">
          <path d="M6 26 16 6h40l10 20v10a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3Z"/>
          <path d="M6 26h60M12 33h4M20 33h4"/>
          {i===0?<><ellipse cx="36" cy="16" rx="14" ry="7"/><ellipse cx="36" cy="16" rx="3" ry="1.5"/></>:
          i===1?<path d="M22 22l4-12h20l4 12ZM28 13h16m-15 4h14"/>:<><path d="M32 32h26"/><circle cx="49" cy="18" r="7"/></>}
        </svg>
        <span>{drive.letter}{':\\'}</span>
      </button>)}
    </div>
    <Readout label={item?.code+' · '+item?.type}>
      {at===chosen?'Root used by the code.':'Comparison root. The code still uses '+drives[chosen].letter+':.'}
    </Readout>
    <small>Pick any root to compare. A reported drive type does not identify its connection or file system.</small>
  </>;
}

function Flags({chosen}:Choice){
  const [at,inspect]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Inspect the two device snapshots" labels={['Before start','After start']} active={at} choose={inspect}/>
    <div className="sys-flag">
      <span><Icon name="check" size={16}/>Query succeeded</span>
      <span data-on={!!at}><i/>{at?'DN_STARTED set':'DN_STARTED clear'}</span>
    </div>
    <Readout label={at?'Device started':'Device has not started'}>
      {at===chosen?'Queried record.':'Comparison record.'} The query succeeds in both snapshots.
    </Readout>
  </>;
}

function Stage({chosen,service}:Choice&{service:boolean}){
  const [at,select]=useState<number>(chosen);
  const item=reports[at];
  const update=updates[at];
  return <>
    <ExploreOptions title={'Inspect a stage · code uses '+(service?reports[chosen].state:updates[chosen].stage)}
      labels={service?reports.map(s=>s.state):updates.map(s=>s.stage)} active={at} choose={select}/>
    <div className="figure-pair">
      <div><small>{service?'Status query':'Content ready'}</small>
        <b>{service?'Success':update?.downloaded?'Yes':'No'}</b></div>
      <div data-active={service?at===1:update?.installed}>
        <small>{service?'Process ID':'Installed'}</small>
        <b>{service?item?.id:update?.installed?'Yes':'No'}</b>
      </div>
    </div>
    <Readout label={service?item?.output:update?.output}>{service?
      'A status record can be readable even when its process ID is unusable.':
      'Downloading the files and finishing installation are separate milestones.'}</Readout>
  </>;
}

function Startup({chosen}:Choice){
  const [at,select]=useState(0);
  return <>
    <ExploreOptions title="When is the type observed?" labels={['Start the machine','Query later']} active={at} choose={select}/>
    <Rail items={['UEFI','Boot Manager','OS loader','Desktop']} active={at?3:0}/>
    <Readout label={at?'Reported · UEFI':'Expected · '+(chosen?'BIOS':'UEFI')}>
      {at?(chosen?'Different · the desktop reports UEFI.':'Match · both values indicate UEFI.'):
        'The expected value changes only the comparison. This machine always starts with UEFI.'}
    </Readout>
  </>;
}

function Timing({chosen}:Choice){
  const [rate,select]=useState(0);
  const freq=rate?5000000:10000000;
  const {ms,us,seconds}=clockUnits(freq);
  return <>
    <ExploreOptions title="Frequency · example uses 10 MHz" labels={['10 MHz','5 MHz']} active={rate} choose={select}/>
    <div className="sys-clock" aria-hidden="true">
      <Icon name="clock"/>
      <div><i style={{width:ms*20+'%'}}/></div>
      <b>5 ms</b>
    </div>
    <Readout label={chosen?us.toLocaleString('en-US')+' µs':ms+' ms'}>
      25,000 counts ÷ {freq.toLocaleString('en-US')} counts/s = {seconds} s
    </Readout>
    <small>Compare the same tick difference on two counters.</small>
  </>;
}

function MachineView({chosen}:Choice){
  const [at,select]=useState<number>(chosen);
  const machine=machineViews[at];
  return <>
    <ExploreOptions title="Compare builds on one x64 desktop" labels={['x86 build','x64 build']} active={at} choose={select}/>
    <div className="sys-platform">
      <b>{machine?.image} application</b>
      <span>{machine?.mode}</span>
      <b>AMD64 system</b>
    </div>
    <Readout label={'Process machine · '+machine?.reported}>
      {at?'UNKNOWN is the expected output for this native build.':'The I386 process uses WOW64 on this desktop.'}
    </Readout>
    <small>The code reads the {machineViews[chosen?1:0].image} recording.</small>
  </>;
}

function Log({chosen}:Choice){
  const [at,select]=useState<number>(chosen);
  const field=logStats[at];
  return <>
    <ExploreOptions title="Read a second property from this log" labels={logStats.map(item=>item.name)} active={at} choose={select}/>
    <div className="sys-log" aria-hidden="true" data-size={!!at}>
      {Array.from({length:128},(_,i)=>i).map(i=><span key={i}/>)}
    </div>
    <Readout label={field?.value.toLocaleString('en-US')+' '+field?.unit}>
      {at?'Only the entire file size is known. The drawing does not imply equal record sizes.':
        'Each mark stands for a record. The same event can appear several times.'}
    </Readout>
  </>;
}

export function SystemFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <Probe summary={systemResult(picture)??''}>
    {scene==='drive'?<Drive chosen={chosen}/>:scene==='architecture'?<MachineView chosen={chosen}/>:
      scene==='startup'?<Startup chosen={chosen}/>:scene==='flags'?<Flags chosen={chosen}/>:
      scene==='log'?<Log chosen={chosen}/>:scene==='ticks'?<Timing chosen={chosen}/>:
      <Stage chosen={chosen} service={scene==='service'}/>}
  </Probe>;
}
