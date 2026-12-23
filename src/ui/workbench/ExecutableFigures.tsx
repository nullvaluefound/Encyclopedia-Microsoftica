import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {assets,binaries,capacities,countRecords,executableResult,moduleName,modulePath,rawLengths,unpackVersion,versions} from '../../domain/executable-model.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/executable-figures.css';

type Picture=Drawing<'executable'>;
type Choice={chosen:Picture['chosen']};

function Binary({chosen}:Choice){
  const [field,select]=useState(0);
  const file=binaries[chosen];
  return <>
    <ExploreOptions title="Compare the two outputs" labels={['Call status','Type field']} active={field} choose={select}/>
    <div className="exe-list">
      {binaries.map((item,i)=><div key={item.name} data-example={chosen===i}>
        <code>{item.name}</code>
        <span>{field===0?item.type===null?'Zero':'Nonzero':item.type??'Unavailable'}</span>
      </div>)}
    </div>
    <Readout label={file.name+' · '+file.label}>
      {field===0?'Only the two program files returned a nonzero call status. Both have valid output fields.':
        'Type 0 describes the helper. The unsuccessful DLL query supplies no type. Ignore any old contents of the output variable.'}
    </Readout>
  </>;
}

function Path({chosen}:Choice){
  const [slots,resize]=useState<number>(capacities[chosen]);
  const {count,complete,text}=modulePath(slots);
  const chars=Array.from({length:24},(_v,i)=>i);
  return <>
    <code>{moduleName}</code>
    <div className="exe-name" aria-hidden="true">
      {chars.map(i=><span key={i} data-place={i>=slots?'past':i<text.length?'name':i===text.length?'null':'spare'}>
        {i<text.length?text[i]:i===text.length?'0':'·'}
      </span>)}
    </div>
    <label>Wide slots · {slots}
      <input type="range" min="5" max="24" value={slots} onChange={e=>resize(Number(e.currentTarget.value))}/>
    </label>
    <Readout label={count+' returned · '+(complete?'complete':'truncated')}>
      {text.length} visible characters and a null. {complete?'The count excludes the null.':'The count equals the capacity. Increase the buffer and retry.'}
    </Readout>
  </>;
}

function Lookup({chosen}:Choice){
  const [kind,select]=useState(0);
  const [at,pick]=useState<number>(chosen);
  const type=kind===0?'RCDATA':'Menu';
  const entry=assets[at]??assets[0];
  const ok=entry.type===type;
  return <>
    <ExploreOptions title="Select a resource type" labels={['RCDATA','Menu']} active={kind} choose={select}/>
    <ExploreOptions title="Select an integer name" labels={assets.map(r=>String(r.id))} active={at} choose={pick}/>
    <div className="exe-list">
      {assets.map((resource,i)=><div key={resource.id} data-match={resource.type===type&&i===at}>
        <code>{resource.type} {resource.id}</code><span>{resource.name}</span>
      </div>)}
    </div>
    <Readout label={ok?'Found · '+entry.name:'No '+type+' '+entry.id}>
      {ok?'Both parts match in this module. The information handle identifies the entry for a later size query.':
        'This number appears in the '+entry.type+' collection. It has no entry under the selected type.'}
    </Readout>
  </>;
}

function Records({chosen}:Choice){
  const [index,select]=useState(0);
  const stride=index?4:3;
  const size=rawLengths[chosen];
  const {count,left}=countRecords(size,stride);
  const groups=Array.from({length:count+(left?1:0)},(_v,i)=>i*stride);
  return <>
    <ExploreOptions title="Group the same bytes" labels={['RGB · 3','RGBA · 4']} active={index} choose={select}/>
    <div className="exe-swatches" aria-hidden="true">
      {groups.map(offset=><div key={offset} data-complete={size-offset>=stride}>
        {['R','G','B','A'].slice(0,stride).map((name,i)=>
          <b key={name} data-channel={offset+i<size?name:'missing'}>{offset+i<size?name:'–'}</b>)}
      </div>)}
    </div>
    <Readout label={size+' B · '+count+' whole · '+left+' left'}>
      {left?'An incomplete final record is shown with a dash for each missing byte.':
        'Every byte participates in a complete group.'} {index?'Four-byte groups are for comparison. The viewer expects RGB.':'The viewer expects three bytes per swatch.'}
    </Readout>
  </>;
}

const fields=['First','Second','Third','Fourth'] as const;
function Version({chosen}:Choice){
  const [part,select]=useState(0);
  const values=unpackVersion(versions[chosen]);
  const ref=unpackVersion(versions[0]);
  const difference=values.findIndex((value,i)=>ref[i]!==value);
  return <>
    <div className="figure-pair">
      {(['MS','LS'] as const).map((side,i)=>
        <div key={side} data-active={Math.floor(part/2)===i}>
          <span>{side} DWORD</span>
          <code>0x{versions[chosen][i]?.toString(16).padStart(8,'0').toUpperCase()}</code>
        </div>)}
    </div>
    <ExploreOptions title="Choose a 16-bit part" labels={fields} active={part} choose={select}/>
    <div className="exe-list">
      {[ref,values].map((v,i)=>{
        const label=i?'Selected':'Reference';
        return <div key={label}><span>{label}</span>
          <code>{fields.map((name,j)=><span key={name}>{j>0?'.':''}<b data-here={j===part}>{v[j]}</b></span>)}</code>
        </div>;
      })}
    </div>
    <Readout label={fields[part]+' · '+(part%2?'low':'high')+' word · '+values[part]}>
      {difference<0?'The four numbers are identical.':
        'First difference at part '+(difference+1)+'. The selected version is '+((values[difference]??0)>(ref[difference]??0)?'later':'earlier')+' in numeric order.'}
    </Readout>
  </>;
}

export function ExecutableFigure({picture}:{picture:Picture}){
  const Component={binary:Binary,path:Path,lookup:Lookup,bytes:Records,version:Version}[picture.scene];
  return <div className="executable-figure"><Probe summary={executableResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
