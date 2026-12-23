import { useState } from 'react';
import { assignments,block,callers,folder,inspectProcessHandle,launchFlags,launchResult,ranges,settings,sizes } from '../../domain/launch-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { ExploreOptions,Probe,Readout } from './FigureControls';
import '../styles/launch-figures.css';

type Picture=Drawing<'launch'>;

function Flags({chosen}:Picture){
  const [mode,set]=useState(1);
  const active=settings[chosen];
  const flags=mode?launchFlags&active.key:launchFlags;
  return <>
    <b>dwFlags = {launchFlags} · mask = {active.key}</b>
    <div className="ep-bits">
      {[...settings].reverse().map(item=><div key={item.key} data-chosen={active===item}>
        <span>{item.field}</span><b>{flags&item.key?1:0}</b><small>Mask {item.key}</small>
      </div>)}
    </div>
    <ExploreOptions title="Inspect bits" labels={['All flags','After AND']} active={mode} choose={set}/>
    <Readout label={mode?active.part+' · '+active.value:'Show + size · 3'}>
      {!mode?'Two flags are set. The position flag is clear.':flags?
        'The mask isolates a set bit. The corresponding setting is available.':
        'The position bit is clear. The viewer must ignore these coordinates.'}
    </Readout>
  </>;
}

function Callers({chosen,scene}:Picture){
  const [mode,set]=useState(scene==='tid'?1:0);
  const key=mode?'tid':'pid';
  const row=callers[chosen],current=callers[0];
  const match=current[key]===row[key];
  return <>
    <div className="ep-people">
      <small>Log row</small><small>PID</small><small>TID</small>
      {callers.map((item,i)=>[
        <b key={item.name} data-focus={i===chosen}>{i} · {item.name}</b>,
        <span key={item.name+'p'} data-focus={!mode&&i===chosen} data-same={!mode&&item.pid===current.pid}>{item.pid}</span>,
        <span key={item.name+'t'} data-focus={!!mode&&i===chosen} data-same={!!mode&&item.tid===current.tid}>{item.tid}</span>,
      ])}
    </div>
    <ExploreOptions title="Compare with the UI caller" labels={['Process ID','Thread ID']} active={mode} choose={set}/>
    <Readout label={current[key]+(match?' = ':' ≠ ')+row[key]}>
      {mode?match?'The row belongs to the calling thread.':row.pid===current.pid?'A different thread in the same process.':
        'A different thread in another process.':match?'The caller and this row share the viewer’s process.':'This row belongs to the helper process.'}
    </Readout>
  </>;
}

function ProcessHandle({chosen}:Picture){
  const [stage,set]=useState(1);
  const {request,returned,state,operation,live,explanation}=inspectProcessHandle(chosen,stage);
  return <>
    <b>{request.target} · PID {request.pid}</b>
    <div className="ep-handles" aria-hidden="true">
      <div data-focus={stage===0}><small>Request</small><b>{request.pid}</b><span>PID</span></div>
      <div data-focus={stage===1}><small>Return</small><b>{returned}</b><span>HANDLE</span></div>
      <div data-focus={stage===2} data-open={live}><small>Table entry</small><b>{state}</b><span>{live?'Query right':'No reference'}</span></div>
    </div>
    <ExploreOptions title="Handle lifetime" labels={['Request','Return','Cleanup']} active={stage} choose={set}/>
    <Readout label={operation}>
      {explanation} Table entry · {state.toLowerCase()}.
    </Readout>
  </>;
}

const units=Array.from(block,(value,offset)=>({value,offset}));
const path=Array.from(folder+'\0',(char,offset)=>({char,position:offset+1}));

function Strings({chosen}:Picture){
  const [view,set]=useState(0);
  const {start,end}=ranges[chosen];
  const row=chosen===2?'End of block':assignments[chosen];
  return <>
    <b>Environment · {block.length} UTF-16 units</b>
    <div className="ep-string" aria-hidden="true">
      {units.map(({value,offset:i})=><div key={i} data-null={value==='\0'} data-focus={view?value==='\0':i>=start&&i<=end}>
        <small>{i}</small><b>{value==='\0'?'∅':value}</b></div>)}
    </div>
    <ExploreOptions title="Zero-based positions · ∅ means null" labels={['Selected entry','Nulls']} active={view} choose={set}/>
    <Readout label={view?'Nulls at 7, 16 and 17':row}>
      {view?'The first two nulls end the assignments. The third ends the list.':chosen===2?
        'Position 17 holds the extra null after entry 1. There is no third string.':
        'Text starts at '+start+' and occupies '+(end-start)+' units. The entry ends with a null at '+end+'.'}
    </Readout>
  </>;
}

function Temp({chosen}:Picture){
  const [view,set]=useState(1);
  const capacity=sizes[chosen],need=folder.length+1;
  const enough=capacity>=need;
  return <>
    <div className="ep-one">
      <div><span>TMP</span><b>{assignments[1].slice(4)}</b></div>
      <div><span>TEMP</span><b>D:\B</b></div>
    </div>
    <small>Required text and terminator · ∅ means null</small>
    <div className="ep-string" aria-hidden="true">
      {path.map(({char,position})=><div key={position}
        data-focus={!!view&&position<=capacity} data-null={char==='\0'} data-missing={!!view&&position>capacity}>
        <small>{position}</small><b>{char==='\0'?'∅':char}</b>
      </div>)}
    </div>
    <ExploreOptions title="Inspect the temporary path" labels={['Search order','Buffer fit']} active={view} choose={set}/>
    <Readout label={!view?'TMP → '+folder:enough?'Length '+folder.length+' · '+(capacity-need)+' spare':'Need '+need+' · '+(need-capacity)+' short'}>
      {!view?'TMP comes first for this non-system process. TEMP is present but unused.':enough?
        'The returned length includes the last separator. The null takes one more position.':
        'The diagram shows the required path. The advertised buffer cannot hold this complete string.'}
    </Readout>
  </>;
}

export function LaunchFigure({picture}:{picture:Picture}){
  const Scene={flags:Flags,pid:Callers,tid:Callers,handle:ProcessHandle,strings:Strings,temp:Temp}[picture.scene];
  return <div className="launch-figure"><Probe summary={launchResult(picture)}>
    <Scene {...picture}/>
  </Probe></div>;
}
