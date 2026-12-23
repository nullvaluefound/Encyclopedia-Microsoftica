import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { afterCollection, batches, checkpoints, countsAt, intervalBytes, managedResult, modules, objects, scopes, versionFields } from '../../domain/managed-model.ts';
import { Icon } from './Icon';
import '../styles/managed-figures.css';

type Picture=Drawing<'managed'>;
type Index=Picture['chosen'];
type Choice={chosen:Index};
const levels=[0,1,2] as const;

function Version({chosen}:Choice){
  const [focus,select]=useState(2);
  const current=modules[chosen];
  const other=modules[chosen===1?2:1];
  return <>
    <span>Compare {current.name} with {other.name} · {other.context}</span>
    <div className="clr-versions">
      {versionFields.map((field,i)=>
        <button key={field} type="button" aria-pressed={focus===i} onClick={()=>select(i)}>
          <small>{field}</small><b>{current.version[i]}</b>
          <span>{other.version[i]}</span>
        </button>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{versionFields[focus]} · {current.version[focus]===other.version[focus]?'Same':'Different'}</b>
      <span>{current.context} {current.version[focus]} · {other.context} {other.version[focus]}</span>
    </div>
  </>;
}
function Context({chosen}:Choice){
  const [shared,set]=useState(false);
  return <>
    <div className="clr-modules">
      {modules.map((item,i)=><div key={item.context} data-current={i===chosen}>
        <span>{item.context}</span><b>{item.name} {item.version.join('.')}</b>
      </div>)}
    </div>
    <div className="figure-choices">
      <button type="button" aria-pressed={!shared} onClick={()=>set(false)}>Separate types</button>
      <button type="button" aria-pressed={shared} onClick={()=>set(true)}>Shared type</button>
    </div>
    <div className="clr-tree">
      <b>Preview</b><b>Print</b>
      {shared?<span>One Viewer.Tile definition</span>:<><span>Maps.Tile · A</span><span>Maps.Tile · B</span></>}
    </div>
    <div className="chip-readout" role="status">
      <b>{shared?'Same defining assembly':'Different assembly instances'}</b>
      <span>{shared?'Both use a definition from the shared Viewer assembly.':'Two copies define Maps.Tile independently.'}</span>
    </div>
  </>;
}
function Promotion({chosen}:Choice){
  const [scope,select]=useState<Index>(0);
  const [live,set]=useState(true);
  const {generation,action}=afterCollection(chosen,scope,live);
  return <>
    <div className="clr-reference" data-live={live}>
      <span>Root</span>
      <i aria-hidden="true">{live?<Icon name="next" size={16}/>:<Icon name="close" size={16}/>}</i>
      <b>{objects[chosen]}</b>
    </div>
    <button type="button" onClick={()=>set(!live)}>{live?'Remove last reference':'Restore reference'}</button>
    <span>Later collection through generation</span>
    <div className="clr-levels">
      {levels.map(level=><button type="button" key={level} aria-pressed={level===scope} onClick={()=>select(level)}>
        Gen {level}
      </button>)}
    </div>
    <div className="clr-levels">
      {levels.map(level=><span key={level} data-active={level<=scope}>
        <small>{level<=scope?'Included':'Skipped'}</small>
        <b>{generation===level?objects[chosen]:'–'}</b>
      </span>)}
    </div>
    <div role="status" className="chip-readout">
      <b>{action}</b>
      <span>Generation {chosen} → {generation===null?'space reusable':'generation '+generation}</span>
    </div>
    <small>The later collection is separate from the original query.</small>
  </>;
}

function Counts({chosen}:Choice){
  const [at,move]=useState<number>(scopes.length);
  const counts=countsAt(at);
  return <>
    <span>Events · highest generation collected</span>
    <div className="clr-visits">
      {scopes.map((value,i)=>({value,i})).map(({value,i})=><span key={i} data-seen={i<at} data-on={value>=chosen&&i<at}>{value}</span>)}
    </div>
    <div className="clr-levels">
      {levels.map(level=><span key={level} data-active={chosen===level}>
        <small>Gen {level}</small><b key={counts[level]}>{counts[level]}</b></span>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{at} of {scopes.length} events · Gen {chosen} count {counts[chosen]}</b>
      <span>{!at?'Counters reset':scopes[at-1]===0?'Last event covers generation 0 only':
        scopes[at-1]===1?'Last event covers generations 0 and 1':'Last event covers all generations'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" onClick={()=>move(0)} disabled={at===0}>Start over</button>
      <button type="button" onClick={()=>move(at+1)} disabled={at===scopes.length}>Next event<Icon name="next" size={14}/></button>
    </div>
  </>;
}

function Bytes({chosen}:Choice){
  const [live,set]=useState(false);
  const {allocated,reachable,unreachable}=intervalBytes(chosen);
  return <>
    <div className="figure-choices">
      <button type="button" aria-pressed={!live} onClick={()=>set(false)}>Allocated</button>
      <button type="button" aria-pressed={live} onClick={()=>set(true)}>Still reachable</button>
    </div>
    <span>Three batches · bytes</span>
    <div className="clr-batches">
      {batches.map((size,i)=><span key={size} data-on={i>=chosen&&(!live||i===1)} style={{flex:size}}>{size}</span>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{live?reachable+' reachable · '+unreachable+' unreachable':checkpoints[3]+' − '+checkpoints[chosen]+' = '+allocated+' B'}</b>
      <span>{live?'Only the middle batch remains live.':'The current reading includes all three batches.'}</span>
    </div>
    <small>Only the selected interval contributes to the totals. The managed counter itself reports the cumulative allocation.</small>
  </>;
}

export function ManagedFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <div className="clr-figure">
    <span className="sr">{managedResult(picture)}</span>
    {scene==='version'?<Version chosen={chosen}/>:scene==='context'?<Context chosen={chosen}/>:
      scene==='promotion'?<Promotion chosen={chosen}/>:scene==='counts'?<Counts chosen={chosen}/>:<Bytes chosen={chosen}/>}
  </div>;
}
