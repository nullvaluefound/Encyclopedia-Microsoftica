import { useMemo, useRef, useState } from 'react';
import { findEntries, referenceEntries, matchedPart, type IndexEntry, type EntryKind } from '../../domain/reference.ts';
import { focusAfterOpen, focusNextFrame } from './focus';
import { reachTerm } from './ReadingPlace';
import { Icon } from './Icon';
import { layerLabels } from './labels';
import { useBench } from './session';

export type Kind=EntryKind|'Maps'|'Atlas'|'Sources'|'Files'|'Results';
export function IndexSections({kind,select}:{kind:Kind;select(kind:Kind):void}) {
  return <fieldset className="index-sections">
    <legend className="sr">Browse by</legend>
    {(['Maps','Articles','Components','APIs','Results','Files','Terms','Sources','Atlas'] as const).map(section=>
      <button key={section} type="button" onClick={()=>select(section)} aria-pressed={section===kind}>
        {section==='Atlas'&&<Icon name="compass" size={16}/>}{section}
      </button>)}
  </fieldset>;
}

function Entry({entry,kind,query,close}:{entry:IndexEntry;kind:EntryKind;query:string;close():void}) {
  const {atlas,dispatch}=useBench();
  const [topic,choose]=useState(entry.topics[0]??'');
  const slice=atlas.directory.slices.get(topic);
  if(!slice)return null;
  const component=kind==='Components';
  const term=kind==='Terms';
  const api=kind==='APIs';
  const open=(as:'article'|'editor'|'map'|'context'|'sources'|'api'|'component')=>{
    close();
    if(as==='component'){
      dispatch({type:'topic',id:topic,selectedId:entry.id,route:'component',pane:'architecture'});
      focusAfterOpen('component');
      return;
    }
    if(as==='api'){
      dispatch({type:'topic',id:topic,selectedId:slice.anchor,route:'api',pane:'architecture',apiPart:matchedPart(atlas,topic,query)});
      focusAfterOpen('api');
      return;
    }
    if(term&&(as==='context'||as==='sources')){
      dispatch({type:'select',id:entry.id,sources:as==='sources'});
      focusAfterOpen('context');
      return;
    }
    if(as==='sources')return;
    dispatch({type:'topic',id:topic,route:as==='article'?'article':'explore',
      pane:as==='editor'?'simulation':as==='context'?'context':'architecture',
      ...(term?{selectedId:as==='article'?entry.id:entry.subject}:component?{selectedId:entry.id}:api||as==='editor'?{selectedId:slice.anchor}:{})});
    if(term&&as==='article'){
      focusNextFrame(()=>reachTerm(entry.id));
    }else focusAfterOpen(as);
  };
  const badge=entry.category?layerLabels[entry.category][0]+' · '+entry.note:
    api?(entry.helper?'Teaching helper':'Example')+' · '+entry.note:entry.group+' · '+entry.note;
  return <li className="reference-entry" data-entry={entry.id} data-layer={entry.category}>
    <button type="button" className="open-entry" onClick={()=>open(component||term?'context':api?'editor':'article')}>
      <span><small className="eyebrow">{badge}</small>
        <b>{entry.heading}</b><span>{entry.detail}</span></span>
      <Icon name="next" size={18}/>
    </button>
    <div className="entry-options">
      {term&&entry.subject&&<small>{atlas.node(entry.subject).title}</small>}
      {component && (entry.topics.length>1 ?
        <select aria-label={'Topic for '+entry.heading} value={topic} onChange={event=>choose(event.target.value)}>
          {entry.topics.map(id=><option value={id} key={id}>{atlas.directory.slices.get(id)?.label}</option>)}
        </select> : <small>{slice.label}</small>)}
      <div className="actions">
        {api&&<button type="button" className="text-link" onClick={()=>open('api')}>
          <Icon name="source" size={15}/>Reference</button>}
        {component&&<button type="button" className="text-link" onClick={()=>open('component')}>
          <Icon name="blocks" size={15}/>Entry</button>}
        {term&&<button type="button" className="text-link" onClick={()=>open('sources')}>
          <Icon name="book" size={15}/>Sources</button>}
        {kind!=='Articles'&&<button type="button" className="text-link" onClick={()=>open('article')}>
          <Icon name="book" size={15}/>Article</button>}
        <button type="button" className="text-link" onClick={()=>open('map')}>
          <Icon name="diagram" size={15}/>Map</button>
        {kind==='Articles'&&<button type="button" className="text-link" onClick={()=>open('editor')}>
          <Icon name="code" size={15}/>Code</button>}
      </div>
    </div>
  </li>;
}

const pageSize=15;
export function Index({kind,close}:{kind:EntryKind;close():void}){
  const {atlas}=useBench();
  const [initial,letter]=useState('');
  const [group,select]=useState('');
  const [query,search]=useState('');
  const [offset,move]=useState(0);
  const results=useRef<HTMLOListElement>(null);
  const entries=useMemo(()=>referenceEntries(atlas,kind),[kind,atlas]);
  const groups=[...new Map(entries.map(entry=>[entry.group,entry.category?layerLabels[entry.category][0]:entry.group]))]
    .sort((a,b)=>a[1].localeCompare(b[1],'en'));
  const {initials,matches}=findEntries(entries,query,group,initial);
  const components=kind==='Components';
  const noun=kind==='APIs'?'APIs':kind==='Terms'?'a term':kind.toLowerCase();
  function reset(){search('');select('');letter('');move(0);}
  function page(start:number){
    move(start);
    focusNextFrame(()=>{
      const first=results.current?.querySelector<HTMLButtonElement>('.open-entry');
      first?.focus({preventScroll:true});
      first?.scrollIntoView({block:'nearest'});
    });
  }
  const pagination=<div className="index-pages">
    <button type="button" disabled={!offset} onClick={()=>page(offset-pageSize)} aria-label="Previous entries"><Icon name="back"/></button>
    <button type="button" disabled={offset+pageSize>=matches.length} onClick={()=>page(offset+pageSize)} aria-label="Next entries"><Icon name="next"/></button>
  </div>;
  return <div className="reference">
    <p>{components?'Select a component to inspect it. For shared components, choose the topic to open.':
      kind==='Terms'?'Search definitions, aliases and the components they describe. Choose a term to read it in context.':
      kind==='APIs'?'Search names and parameters. Open a title to edit code or choose Reference to inspect the call. Teaching helpers are fictional.':
        'Choose a question to read, follow the steps, then try an experiment.'}</p>
    <div className="course-filters">
      <input type="search" aria-label={'Find '+noun} placeholder={'Find '+noun+'…'} maxLength={100}
        value={query} onChange={event=>{search(event.target.value);move(0);letter('');}}/>
      <select aria-label={components?'Component layer':'Topic group'} value={group}
        onChange={event=>{select(event.target.value);move(0);letter('');}}>
        <option value="">{components?'All layers':'All groups'}</option>
        {groups.map(([id,label])=><option key={id} value={id}>{label}</option>)}
      </select>
      <select className="initial-picker" aria-label="First letter" value={initial}
        onChange={event=>{letter(event.target.value);move(0);}}>
        <option value="">All letters</option>
        {initials.map(key=><option value={key} key={key}>{key}</option>)}
      </select>
    </div>
    <fieldset className="alphabet"><legend className="sr">First letter</legend>
      {['',...initials].map(key=><button key={key} type="button" aria-pressed={initial===key}
        onClick={()=>{letter(key);move(0);}}>{key||'All'}</button>)}
    </fieldset>
    <div className="bar">
      <small role="status">{matches.length?offset+1+'–'+Math.min(matches.length,offset+pageSize)+' of '+matches.length:'No matches'} · {kind}</small>
      {(query||group||initial)&&<button type="button" className="text-link" onClick={reset}>Clear filters</button>}
      {matches.length>pageSize && pagination}
    </div>
    <ol className="index-results" ref={results} start={offset+1} aria-label={kind}>
      {matches.slice(offset,offset+pageSize).map(row=><Entry key={row.id} entry={row} kind={kind} query={query} close={close}/>)}
    </ol>
    {matches.length>pageSize && <div className="bar">
      <small>Page {offset/pageSize+1} of {Math.ceil(matches.length/pageSize)}</small>{pagination}
    </div>}
  </div>;
}
