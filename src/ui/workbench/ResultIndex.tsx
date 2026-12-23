import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { labPreset } from '../../application/workbench.ts';
import { atlasFor } from '../../domain/atlas.ts';
import { callGuide } from '../../domain/reference.ts';
import { findResults, resultRows, type ResultRow, type ResultTarget } from '../../domain/results.ts';
import { Dialog } from './Controls';
import { usePages } from './CoursePages';
import { dialogOpener, focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';
import '../styles/result-index.css';

function Case({row,compare,close}:{row:ResultRow;compare?:((topic:string)=>void)|undefined;close():void}){
  const {atlas,state,dispatch}=useBench();
  const [show,preview]=useState(false);
  const path=atlasFor(atlas,row.id);
  const target=labPreset(path,state,row.label);
  if(!target)return null;
  const language=path.records.languageExamples.find(ex=>ex.language===target.language);
  const {id,component,call,label}=row;
  const guide=callGuide(path);
  function open(as:'api'|'map'|'sources'|'editor'|'example',replace=false){
    if(as==='example'&&!replace&&target?.conflict){preview(true);return;}
    close();
    if(as==='example')dispatch({type:'lab-preset',id,label,replace});
    else dispatch({type:'topic',id,route:as==='api'?'api':'explore',
      pane:as==='editor'?'simulation':as==='sources'?'context':'architecture',
      selectedId:as==='map'?component:as==='sources'?language?.id??path.labAnchor:path.labAnchor,
      tab:as==='sources'?'Sources':'Overview'});
    focusAfterOpen(as==='example'?'editor':as==='sources'?'context':as);
  }
  return <li className="result-case" data-topic={id} data-choice={label} data-layer={path.node(component).layer}>
    <div className="case-heading">
      <small>{row.topic}{row.helper&&' · Teaching helper'}</small>
      <h3>{call}</h3>
    </div>
    <div className="case-values">
      <p><span>{row.parameter}</span> <code>{row.value}</code></p>
      {row.factor&&<p><span>{row.factor.name}</span> <code>{row.factor.initial}</code></p>}
      <p><Icon name="down" size={16}/><b>{row.status}</b></p>
      <strong>{row.output}</strong>
    </div>
    <p>{row.explanation}</p>
    <details>
      <summary>Example assumptions</summary>
      <p>{row.assumption}</p>
      {guide&&<p>{guide.result}</p>}
    </details>
    <div className="case-actions">
      <button className="primary" type="button" aria-haspopup={target.conflict?'dialog':undefined}
        onClick={dialogOpener(()=>open('example'))}><Icon name="code" size={15}/>Try {label}</button>
      {compare&&<button type="button" onClick={()=>compare(id)}><Icon name="swap" size={15}/>Compare inputs</button>}
    </div>
    <div className="case-links">
      {guide&&<button type="button" className="text-link" onClick={()=>open('api')}><Icon name="source" size={15}/>Reference</button>}
      <button type="button" className="text-link" onClick={()=>open('map')}><Icon name="diagram" size={15}/>Map</button>
      <button type="button" className="text-link" onClick={()=>open('sources')}><Icon name="book" size={15}/>Sources</button>
    </div>
    {show&&<Dialog title="Keep your draft or load this example?" close={()=>preview(false)}>
      <p>Loading {label} replaces the {language?.title} draft and clears its current result in {row.topic}.</p>
      <pre className="result-preview">{target.text}</pre>
      <div className="actions">
        <button type="button" onClick={()=>open('editor')}>Open my draft</button>
        <button type="button" onClick={()=>open('example',true)}>Replace with {label}</button>
        <button type="button" onClick={()=>preview(false)}>Cancel</button>
      </div>
    </Dialog>}
  </li>;
}

export default function ResultIndex({initial,close}:{initial:ResultTarget|undefined;close():void}){
  const {atlas}=useBench();
  const rows=useMemo(()=>resultRows(atlas.directory),[atlas.directory]);
  const groups=[...new Set(rows.map(row=>row.group))].sort();
  const [query,search]=useState(initial?.query??'');
  const [group,filter]=useState('');
  const [topic,choose]=useState(initial?.topic);
  const [comparing,select]=useState<string>();
  const listing=useMemo(()=>findResults(rows,query,group,topic),[rows,query,group,topic]);
  const others=comparing?rows.filter(row=>row.id===comparing):undefined;
  const {summary,page,start,top,bottom}=usePages(listing,8,'worked examples',JSON.stringify([query,group,topic]));
  const root=useRef<HTMLDivElement>(null);
  const returning=useRef<ResultRow|null>(null);
  const restore=useRef(false);
  const examples=others??page;
  const sameTopic=comparing??topic;
  const name=sameTopic?atlas.directory.slices.get(sameTopic)?.label:undefined;
  useLayoutEffect(()=>{
    if(!restore.current)return;
    restore.current=false;
    const target=comparing?root.current?.querySelector<HTMLElement>('.result-return'):
      Array.from(root.current?.querySelectorAll<HTMLLIElement>('.result-case')??[])
        .find(item=>item.dataset.choice===returning.current?.label&&item.dataset.topic===returning.current?.id)?.querySelector<HTMLElement>('.case-actions button:last-child');
    target?.scrollIntoView({block:comparing?'start':'center'});
    target?.focus({preventScroll:true});
  },[comparing]);
  function back(){
    restore.current=true;
    select(undefined);
  }
  function reset(){
    filter('');search('');choose(undefined);
    root.current?.querySelector('input')?.focus();
  }
  return <div className="reference result-index" ref={root}>
    {comparing?<div className="case-banner">
      <button type="button" className="result-return" onClick={back}><Icon name="back" size={16}/>Back to results</button>
      <b>{name} · {examples.length} inputs</b>
    </div>:<>
      <p>Find a worked example by call, output or label. A label can summarize a teaching scenario. Check the reference for the actual return type.</p>
      <div className="result-filters">
        <input type="search" maxLength={100} value={query} aria-label="Find a result"
          placeholder="Try ERROR_MORE_DATA, S_FALSE or short read…" onChange={e=>search(e.target.value)}/>
        {topic?<button type="button" onClick={()=>choose(undefined)}><Icon name="close" size={16}/>All topics</button>:
          <select aria-label="Result topic group" value={group} onChange={e=>filter(e.target.value)}>
            <option value="">All groups</option>
            {groups.map(item=><option value={item} key={item}>{item}</option>)}
          </select>}
      </div>
      {!topic&&!query&&!group&&<div className="result-picks">
        <small>Try</small>
        {['ERROR_MORE_DATA','S_FALSE','WAIT_TIMEOUT','Short read'].map(key=>
          <button key={key} type="button" className="text-link" onClick={()=>search(key)}>{key}</button>)}
      </div>}
      <div className="bar">
        <small role="status">{name&&name+' · '}{listing.length?summary+' worked '+(listing.length===1?'example':'examples'):'No matching examples'}</small>
        {(query||group||topic)&&<button type="button" className="text-link" onClick={reset}>Clear filters</button>}
        {top}
      </div>
    </>}
    {!examples.length&&<p>Try a shorter phrase or the name of the call. This index covers the presets in the single-call labs.</p>}
    <ol aria-label="Worked examples" className="case-list" start={comparing?1:start+1}>
      {examples.map(row=><Case key={row.id+'-'+row.label} row={row} close={close}
        compare={comparing||topic&&!query?undefined:id=>{
          returning.current=row;
          restore.current=true;
          select(id);
        }}/>)}
    </ol>
    {!comparing&&bottom}
  </div>;
}
