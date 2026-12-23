import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { filelistResult, extension, files, kept, matches, nameOrder, names, pairs, patterns } from '../../domain/filelist-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/filelist-figures.css';

type Picture=Drawing<'filelist'>;
type Chosen={chosen:0|1|2};
function Records({labels}:{labels:readonly string[]}){
  return <div className="fl-files">
    {files.slice(0,labels.length).map((name,i)=>
      <div key={name} data-primary={!!labels[i]}>
        <span aria-hidden="true">{i+1}</span><b>{name}</b><span>{labels[i]||'—'}</span>
      </div>)}
  </div>;
}
function First({chosen}:Chosen){
  const [pattern,set]=useState<number>(chosen);
  const items=matches(pattern);
  return <>
    <Records labels={files.map(name=>items[0]===name?'First':items.includes(name)?'Later':'')}/>
    <ExploreOptions title="Search this folder for" labels={patterns} active={pattern} choose={set}/>
    <Readout label={items.length?'Search open · '+items[0]:'No handle · no match'}>
      {items.length?'The first record is ready. '+(items.length-1)+' further matches in this example. The host must close the search.':'The first lookup reports ERROR_FILE_NOT_FOUND. No output record is usable.'}
    </Readout>
  </>;
}
function Next({chosen}:Chosen){
  const [copied,set]=useState(chosen+1);
  const items=matches(0);
  const name=items[copied];
  return <>
    <Records labels={items.map((_,i)=>i<copied?'Saved':i===copied?'Returned':'')}/>
    <div className="fl-actions">
      <button type="button" disabled={copied===1} onClick={()=>set(1)}>Restart</button>
      <button type="button" disabled={!name} onClick={()=>set(copied+1)}>Copy and advance</button>
    </div>
    <Readout label={name?name+' · row '+(copied+1):'End · 3 rows kept'}>
      {name?'The working record contains a new match. Save its name before asking for the next one.':'ERROR_NO_MORE_FILES. The viewer ignores the output record and still needs to close the search.'}
    </Readout>
  </>;
}
function Extension({chosen}:Chosen){
  const [index,set]=useState<number>(chosen);
  const name=names[index]??'';
  const {position,suffix}=extension(name);
  return <>
    <div className="fl-word">
      {[...name,'NUL'].map((ch,i)=>({ch,i})).map(({ch,i})=>
        <div key={i} data-suffix={i>=position&&i<name.length} data-start={i===position}>
          <b>{ch}</b><span>{i}</span>
        </div>)}
    </div>
    <ExploreOptions title="Inspect this name buffer" labels={names} active={index} choose={set}/>
    <Readout label={'Offset '+position+' · '+(suffix||'no extension')}>
      { (name.length+1)+' wide characters including NUL. '+(suffix?'The result points to the period.':'The result points to the terminating null.')}
    </Readout>
  </>;
}
function Order({chosen}:Chosen){
  const [pair,set]=useState<readonly [number,number]>(pairs[chosen]);
  const [left,right]=pair;
  return <>
    <div className="fl-order">
      {([0,1] as const).map(i=>
        <label key={i}>{i===0?'Left':'Right'}
          <b>Part<em>{pair[i]}</em>.txt</b>
          <input type="range" min="1" max="20" value={pair[i]} aria-label={i===0?'Left number':'Right number'}
            onChange={e=>{const n=+e.currentTarget.value;set(i===0?[n,right]:[left,n])}}/>
        </label>)}
    </div>
    <div className="fl-actions">
      <button type="button" disabled={left===right} onClick={()=>set([right,left])}>Swap names</button>
      <button type="button" disabled={left===right} onClick={()=>set([left,left])}>Make equal</button>
    </div>
    <Readout label={nameOrder(left,right)}>
      {left===right?'The prepared names are identical.':'Ascending display order · Part'+Math.min(left,right)+'.txt then Part'+Math.max(left,right)+'.txt.'}
    </Readout>
  </>;
}
function Close({chosen}:Chosen){
  const [stage,set]=useState(1);
  const count=chosen+1;
  return <>
    <Records labels={matches(0).map((_,i)=>i<count?'Saved':'')}/>
    <ExploreOptions title="View search lifetime" labels={['Before close','After close']} active={stage} choose={set}/>
    <Readout label={stage?kept(count):count+' saved · search open'}>
      {stage?'The old handle cannot supply any more names. The saved rows are independent copies.':
        count===3?'No more matches remain. The search still needs to be closed.':'The viewer can ask for another name or close early.'}
    </Readout>
  </>;
}

export function FileListFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'first':return <First chosen={chosen}/>;
      case 'next':return <Next chosen={chosen}/>;
      case 'extension':return <Extension chosen={chosen}/>;
      case 'order':return <Order chosen={chosen}/>;
      case 'close':return <Close chosen={chosen}/>;
    }
  }
  return <Probe summary={filelistResult(picture)??''}>{panel()}</Probe>;
}
