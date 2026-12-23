import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { nativeopsResult, wideInputs, classes, waitCases, versionFields } from '../../domain/nativeops-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/nativeops-figures.css';

type Picture=Drawing<'nativeops'>;
type Chosen={chosen:0|1|2};
function TextLength({chosen}:Chosen){
  const [at,change]=useState(0);
  const {units,text}=wideInputs[chosen];
  const labels=['Data','Null','Whole buffer'];
  const total=units.length*2;
  const counts=[total,2,total+2];
  return <>
    <div className="runtime-words" aria-hidden="true">
      {[...units,'0000'].map((word,i)=><div key={word} data-on={at===2||(i===units.length)===(at===1)}>
        <small>{i===units.length?'Null':'Unit '+(i+1)}</small><b>{word}</b><small>2 bytes</small>
      </div>)}
    </div>
    <ExploreOptions title="Inspect stored units" labels={labels} active={at} choose={change}/>
    <Readout label={text+' · '+counts[at]+' bytes'}>
      {at===2?'The sample buffer includes the terminator. Only the first '+total+' bytes count toward Length.':
        at===1?'The last 0000 occupies space but contributes zero bytes to Length.':
        'Length includes '+units.join(' and ')+'. '+(chosen===1?'These two units form one surrogate pair.':'Each of these units represents a single scalar.')}
    </Readout>
  </>;
}

function Ownership({chosen}:Chosen){
  const [phase,change]=useState(1);
  const allocated=chosen===1;
  const result=allocated?['No buffer','Allocated','Released'][phase]:'Caller array';
  return <>
    <div className="figure-facts">
      <div><span>ANSI source</span><b>NT · 2 bytes</b></div>
      <div data-active={phase===1}><span>Destination</span><b>{result}</b></div>
      <div data-active={allocated&&phase===2}><span>Release due</span><b>{allocated&&phase===1?'Yes':'No'}</b></div>
    </div>
    <ExploreOptions title="Conversion lifetime" labels={['Before','Converted','After use']} active={phase} choose={change}/>
    <Readout label={allocated?'Routine allocation':'Caller storage'}>
      {allocated?['The source is ready. This example starts with a fresh destination.','The wide result occupies four data bytes. Its new buffer needs a matching release.',
        'RtlFreeUnicodeString releases the converted buffer. The original ANSI text survives.'][phase]:
        'The caller maintains its own destination throughout the example. No RtlFreeUnicodeString call is needed for this buffer.'}
    </Readout>
  </>;
}

function Severity({chosen}:Chosen){
  const [at,change]=useState(chosen+1);
  const status=classes[at]??classes[0];
  return <>
    <div className="runtime-status" aria-hidden="true">{classes.map((entry,i)=>
      <span key={entry.bits} data-in={i<2} data-on={at===i}>
        <strong>{entry.bits}</strong><small>{i<2?'True':'False'}</small>
      </span>
    )}</div>
    <ExploreOptions title="Explore the severity bits" labels={classes.map(entry=>entry.bits)} active={at} choose={change}/>
    <Readout label={status.label+' · NT_SUCCESS '+(at<2?'true':'false')}>
      0x{status.first} to 0x{status.last}. {at===chosen+1?'The selected sample lies in this range.':'The sample stays in '+classes[chosen+1]?.bits+'. Compare the leading bit.'}
    </Readout>
  </>;
}

function Completion({chosen}:Chosen){
  const [at,change]=useState(0);
  const test=waitCases[chosen];
  return <>
    <div className="figure-facts">
      <div><span>Event</span><b>{test.signal?'Signaled':'Clear'}</b></div>
      <div><span>Timeout</span><b>{test.limit}</b></div>
      <div><span>Alertable</span><b>{test.alert?'Yes':'No'}</b></div>
    </div>
    <ExploreOptions title="Apply a wait test" labels={['Wait ended','Object satisfied']} active={at} choose={change}/>
    <Readout label={test.reason+' · '+(!at||test.signal?'Yes':'No')}>
      {!at?'All three examples return control. Test the reason before using a resource.':test.signal?'The event satisfied this wait.':
        test.alert?'APC delivery explains this completion. No signal was observed.':'An immediate timeout says the object did not satisfy this wait.'}
    </Readout>
  </>;
}

function Version({chosen}:Chosen){
  const [at,change]=useState<number>(chosen);
  const field=versionFields[at]??versionFields[0];
  return <>
    <div className="runtime-words" aria-hidden="true">{versionFields.map(({name,value},i)=>
      <div key={name} data-on={at===i}><small>{i===chosen?'Selected':'Field '+i}</small><b>{value}</b></div>)}</div>
    <ExploreOptions title="Read the prepared structure" labels={['Major','Minor','Build','Features']} active={at} choose={change}/>
    <Readout label={at===3?'No feature test':field.name+' = '+field.value}>
      {at===3?'The version record alone cannot tell you which optional libraries or facilities exist.':
        'The display reads field '+at+' after the successful query. The other fields stay in the same record.'}
    </Readout>
  </>;
}

export function NativeContractFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'text':return <TextLength chosen={chosen}/>;
      case 'conversion':return <Ownership chosen={chosen}/>;
      case 'status':return <Severity chosen={chosen}/>;
      case 'wait':return <Completion chosen={chosen}/>;
      case 'version':return <Version chosen={chosen}/>;
    }
  }
  return <Probe summary={nativeopsResult(picture)??''}>{panel()}</Probe>;
}
