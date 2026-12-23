import {useState} from 'react';
import {
  bitviewResult,codes,cpuKinds,guestAnswers,guestPath,perUser,setup,shared,systemPath,wowCapacity,
} from '../../domain/bitview-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/bitview-figures.css';

const places=Array.from({length:32},(_,i)=>i);
function Slots({path,size}:{path:string;size:number}){
  return <div className="bc-slots" aria-hidden="true">
    {places.map(i=><span key={i} data-fits={i<size} data-need={i<=path.length} data-null={i===path.length}>
      {i===path.length?'∅':path[i]??'·'}
    </span>)}
  </div>;
}
function Pair({labels,values,focus}:{labels:string[];values:string[];focus:number}){
  return <div className="bc-pair">{labels.map((label,i)=><div key={label} data-on={focus===i}>
    <span>{label}</span><b>{values[i]}</b>
  </div>)}</div>;
}
export function SystemFolder({size}:{size:number}){
  const [at,show]=useState(0);
  const fit=size>systemPath.length;
  const count=systemPath.length+(fit?0:1);
  return <div className="bitview-figure"><Probe summary={count+' · '+(fit?'copied':'required')}>
    <b>Required layout · ∅ is the final null</b>
    <Slots path={systemPath} size={size}/>
    <span>{size} available · {fit?size-20+' spare':20-size+' short'} · 20 required</span>
    <ExploreOptions title="Compare path and later access" labels={['Path query','x64 access','x86 access']} active={at} choose={show}/>
    <Readout label={at?(at===1?systemPath:guestPath):count+' · '+(fit?'copied':'required')}>
      {at===0?fit?systemPath+' fits. The return count excludes the final null.':
        'The diagram shows what is needed. There is no complete path to use. Retry with 20 or more.':
        at===1?'Separate example. A typical system library under System32 stays there for the native x64 caller.':
        'Separate example. WOW64 redirects the ordinary system library access to SysWOW64 for the x86 caller.'}
    </Readout>
  </Probe></div>;
}

function Contents({picture}:{picture:Drawing<'bitview'>}){
  const [at,show]=useState(0);
  const {scene,chosen}=picture;
  switch(scene){
    case 'system':
      return <>
        <Pair labels={['Viewer','Windows']} values={['x86','x64']} focus={at===1?0:1}/>
        <ExploreOptions title="Inspect the architecture" labels={['System','Caller']} active={at} choose={show}/>
        <Readout label={at?'x86 under WOW64':bitviewResult(picture)}>
          {at?'The viewer runs x86 code. The comparison in the snippet uses the system field.':
            'The expected code '+codes[chosen]+' names '+cpuKinds[chosen]+'. This x64 installation reports 9.'}
        </Readout>
      </>;
    case 'guest':{
      const answer=guestAnswers[chosen];
      return <>
        <Pair labels={['HRESULT','BOOL']} values={answer===null?['Failure','Ignore']:['S_OK',answer?'TRUE':'FALSE']} focus={at?0:1}/>
        <ExploreOptions title="Inspect the two outputs" labels={['Guest support','Call status']} active={at} choose={show}/>
        <Readout label={at?'HRESULT':bitviewResult(picture)}>
          {at?answer===null?'The call failed. A Boolean cannot establish support.':'The call succeeded. Read the separate flag for the answer.':
            answer===null?'The guest capability remains unknown.':answer?'The x86 guest environment is available.':'No x86 guest environment in this example.'}
        </Readout>
      </>;
    }
    case 'wow':
      return <>
        <Pair labels={['Windows','Capacity']} values={[chosen===2?'x86':'x64',wowCapacity[chosen]+' units']} focus={at?0:1}/>
        <ExploreOptions title="Interpret the result" labels={['Count','System']} active={at} choose={show}/>
        <Readout label={at?(chosen===2?'32-bit Windows':'x64 Windows'):bitviewResult(picture)}>
          {at?chosen===2?'There is no WOW64 directory on 32-bit Windows.':'In this example, '+guestPath+' holds shared x86 code.':
            chosen===2?'Zero reports failure. Increasing the capacity cannot help.':
              chosen===1?'A twenty-unit buffer would hold the path and its null.':'The nineteen characters fit. The successful count excludes the null.'}
        </Readout>
      </>;
    case 'session':{
      const path=chosen===2?perUser:shared;
      return <>
        <b>{setup[chosen]}</b>
        <Pair labels={['Compatibility','Shared system']} values={[path,shared]} focus={at}/>
        <ExploreOptions title="Inspect a directory query" labels={['Current app','System-wide']} active={at} choose={show}/>
        <Readout label={at?'GetSystemWindowsDirectoryW':'GetWindowsDirectoryW'}>
          {at?'The second query always returns '+shared+' here.':path+' · '+path.length+' characters. '+
            (path===shared?'The two paths agree.':'The compatibility query returns a private directory.')}
        </Readout>
      </>;
    }
  }
}

export function BitViewFigure({picture}:{picture:Drawing<'bitview'>}){
  return <div className="bitview-figure">
    <Probe summary={bitviewResult(picture)}><Contents picture={picture}/></Probe>
  </div>;
}
