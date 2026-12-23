import { useMemo, useRef, useState } from 'react';
import { atlasFor, type Source } from '../../domain/atlas.ts';
import { componentEntry, matchUses, type Appearance } from '../../domain/component-entry.ts';
import { Artifacts } from './Dossier';
import { ProgramLinks } from './ProgramButton';
import { LocalLink } from './Article';
import { Icon } from './Icon';
import { FileLinks } from './FileButton';
import { NeighborhoodButton } from './Neighborhood';
import { layerLabels, symbols } from './labels';
import { focusAfterOpen, focusNextFrame } from './focus';
import { useBench } from './session';
import '../styles/component-entry.css';

function Citations({sources,label='Sources'}:{sources:Source[];label?:string}){
  if(!sources.length)return null;
  return <details className="entry-citations">
    <summary>{label} · {sources.length}</summary>
    {sources.map(source=><div key={source.id}>
      <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        <span>{source.title}</span><Icon name="source" size={15}/>
      </a>
      <small>{source.publisher} · {source.locator}</small>
      {source.reviewState==='qualified-stale'&&<small className="warning">Needs another review</small>}
    </div>)}
  </details>;
}

function InContext({item,compared=false}:{item:Appearance;compared?:boolean}){
  const {atlas,dispatch}=useBench();
  const [position,change]=useState(0);
  const [at,choose]=useState(0);
  const {node,moments,topic,links}=item;
  const here=atlasFor(atlas,topic);
  const moment=moments[at];
  const link=links[position];
  const ids=moment?[moment.previous,node.id,moment.next]:link?[link.edge.fromId,link.edge.toId]:[node.id];
  const sources=moment?item.eventSources(moment.event.sourceIds):link?.sources??item.sources;
  function open(as:'component'|'map'|'article'|'api'|'trace'|'context',id=node.id){
    dispatch({type:'topic',id:topic,selectedId:as==='api'?item.anchor:id,
      route:as==='map'||as==='trace'||as==='context'?'explore':as,pane:as==='context'?'context':'architecture'});
    if(as==='trace'&&moment){
      dispatch({type:'step',index:moment.step-1,reveal:true});
      focusNextFrame(()=>document.querySelector<HTMLButtonElement>('#workpad [data-action=trace]')?.focus());
    }else if(as!=='trace')focusAfterOpen(as);
  }
  const choices=moments.length?moments.map(m=>'Step '+m.step+' · '+m.event.title):
    links.map(l=>(l.incoming?'From ':'To ')+l.other.title+' · '+l.edge.label);
  return <section className="entry-use" data-topic={topic} aria-label={'Use in '+item.label}>
    <div className="entry-use-head">
      <small>{compared?'Compared topic':'Current topic'} · {item.group}</small>
      <h4>{item.label}</h4>
      <span>{item.workflow.title}</span>
      {choices.length>1&&<label>
        <span className="sr">{moment?'Choose a visit':'Choose a connection'}</span>
        <select value={moment?at:position} onChange={e=>(moment?choose:change)(Number(e.target.value))}>
          {choices.map((option,i)=><option key={moments[i]?.event.id??links[i]?.edge.id} value={i}>{option}</option>)}
        </select>
      </label>}
    </div>
    <fieldset className="entry-timeline" aria-label={moment?'Neighboring trace steps':'Map relationship'}>
      {ids.filter((id):id is string=>!!id).map((id,i)=>{
        const neighbor=here.node(id);
        const center=node.id===id;
        const side=center?'here':i===0?'before':'after';
        return <div key={side+id} data-layer={neighbor.layer}>
          {i>0&&<Icon name="next" size={15}/>}
          <button type="button" title={neighbor.title} aria-label={center?'Inspect '+neighbor.title:'Read entry for '+neighbor.title}
            data-center={center} onClick={()=>open(center?'context':'component',id)}>
            <Icon name={symbols[neighbor.componentType]} size={18}/>
            <span>{neighbor.shortTitle}</span>
          </button>
        </div>;
      })}
    </fieldset>
    <div className="entry-role" aria-live="polite">
      <small>{moment?'Trace · '+moment.step+' / '+here.events.length:'Map only · outside this trace'}</small>
      <b>{moment?.event.title??link?.edge.label}</b>
      <p>{moment?.event.summary??link?.note}</p>
    </div>
    <div className="actions">
      {moment?<button type="button" onClick={()=>open('trace')}>
        <Icon name="trace" size={16}/>Trace step {moment.step}
      </button>:link&&<button type="button" onClick={()=>open('context',link.edge.id)}>
        <Icon name="next" size={15}/>Inspect link</button>}
      <button type="button" onClick={()=>open('map')}><Icon name="diagram" size={15}/>Map</button>
      <button type="button" onClick={()=>open('article')}><Icon name="book" size={16}/>Article</button>
    </div>
    <Citations sources={sources} label={moment?'Step sources':'Link sources'}/>
    <div className="entry-example">
      <small>{item.helper?'Teaching helper':'Example in '+item.label}</small>
      <button type="button" className="text-link" onClick={()=>open('api')}>
        <code>{item.call}</code><Icon name="next" size={14}/>
      </button>
      {compared&&<FileLinks component={node.id} topic={item.topic} excludeDirect/>}
      <p>{here.chapter?.lab.assumption??here.pack.scenario.locality+' · '+here.pack.scenario.access+' only'}</p>
    </div>
  </section>;
}

type Scope='all'|'trace'|'map';
function FindUse({others,choose}:{others:Appearance[];choose:(id:string)=>void}){
  const {current,dispatch}=useBench();
  const [query,search]=useState('');
  const [scope,limit]=useState<Scope>('all');
  const [start,page]=useState(0);
  const hits=matchUses(others,query,scope);
  const size=6;
  const pageStart=Math.max(0,Math.min(start,Math.floor((hits.length-1)/size)*size));
  const canFilter=others.length>size;
  return <section aria-labelledby="find-use-title" className="find-use">
    <h3 id="find-use-title">Other appearances</h3>
    {canFilter&&<div className="entry-search">
      <input type="search" aria-label="Filter appearances" maxLength={100} autoComplete="off" value={query}
        placeholder="Topic, API or neighbor…" onChange={e=>{search(e.target.value);page(0);}}/>
      <select aria-label="Role in topic" value={scope} onChange={e=>{limit(e.target.value as Scope);page(0);}}>
        <option value="all">All roles</option><option value="trace">In trace</option><option value="map">Map only</option>
      </select>
    </div>}
    {canFilter&&<div className="entry-pages">
      <span role="status">{hits.length?pageStart+1+'–'+Math.min(pageStart+size,hits.length)+' / '+hits.length:'No matching topics'}</span>
      <button type="button" aria-label="Previous appearances" aria-disabled={!pageStart} onClick={()=>page(Math.max(0,pageStart-size))}><Icon name="back"/></button>
      <button type="button" aria-label="Next appearances" aria-disabled={pageStart+size>=hits.length}
        onClick={()=>{if(pageStart+size<hits.length)page(pageStart+size);}}><Icon name="next"/></button>
    </div>}
    <ul>{hits.slice(pageStart,pageStart+size).map(item=><li key={item.topic}>
      <button type="button" className="use-link" onClick={()=>{
        dispatch({type:'topic',id:item.topic,route:'component',selectedId:item.node.id,pane:'architecture'});
        focusAfterOpen('component');
      }}>
        <small>{item.label} · {item.moments.length?'In trace':'Map only'}</small>
        <span>{item.question}</span>
      </button>
      <button type="button" aria-pressed={current.compareId===item.topic} aria-label={'Compare with '+item.label}
        onClick={()=>choose(item.topic)}><Icon name="swap" size={16}/>Compare</button>
    </li>)}</ul>
  </section>;
}

export function ComponentEntry({id}:{id:string}){
  const {atlas,current,dispatch}=useBench();
  const entry=useMemo(()=>componentEntry(atlas,id),[atlas,id]);
  const {general,uses,aliases,neighbors,traced,terms,definitions}=entry;
  const others=uses.slice(1);
  const compare=others.find(use=>use.topic===current.compareId);
  const heading=useRef<HTMLHeadingElement>(null);
  function show(topic?:string,scroll=false){
    dispatch({type:'compare-entry',topic});
    if(scroll)focusNextFrame(()=>{
      heading.current?.focus({preventScroll:true});
      heading.current?.scrollIntoView({block:'start'});
    });
  }
  return <article className="surface learning reading entry-page" id="component-entry" tabIndex={-1} aria-labelledby="entry-title">
    <div className="reading-body" data-layer={general.layer}>
      <header className="entry-intro">
        <div className="entry-title">
          <span><Icon name={symbols[general.componentType]} size={26}/></span>
          <div><small>{layerLabels[general.layer][0]} · {general.componentType.replaceAll('-',' ')} · {general.epistemicLabel}</small>
            <h2 id="entry-title">{general.title}</h2></div>
          <LocalLink component/>
        </div>
        <p>{general.responsibility}</p>
        {aliases.length>0&&<small>Also called · {aliases.join(' · ')}</small>}
        <FileLinks component={general.id}/>
        <div className="entry-counts">
          <span><b>{uses.length}</b> {uses.length===1?'topic':'topics'}</span>
          <span><b>{traced}</b> {traced===1?'trace':'traces'}</span>
          <span><b>{neighbors}</b> {neighbors===1?'neighbor':'neighbors'}</span>
          <NeighborhoodButton id={general.id}/>
        </div>
      </header>
      <section className="entry-context" aria-labelledby="use-title">
        <div className="use-head">
          <h3 id="use-title" tabIndex={-1} ref={heading}>{compare?'Compare uses':'In context'}</h3>
          {others.length>0&&<label>Compare with
            <select aria-label="Compare with topic" value={compare?.topic??''} onChange={e=>{
              show(e.target.value||undefined);
              requestAnimationFrame(()=>heading.current?.parentElement?.scrollIntoView({block:'start'}));
            }}>
              <option value="">Choose a topic</option>
              {others.map(item=><option key={item.topic} value={item.topic}>{item.label} · {item.moments.length?'In trace':'Map only'}</option>)}
            </select>
          </label>}
          {compare&&<button type="button" aria-label="Close comparison" title="Close comparison" onClick={()=>show(undefined,true)}><Icon name="close" size={16}/></button>}
        </div>
        <div className="entry-comparison" data-pair={!!compare}>
          <InContext item={entry.current}/>
          {compare&&<InContext key={compare.topic} item={compare} compared/>}
        </div>
      </section>
      <section className="entry-copy">
        <h3>Responsibilities and scope</h3>
        {definitions.map(def=><div key={def.topic}>
          <small>{definitions.length===1?'Component notes':atlas.directory.slices.get(def.topic)?.chapter?'Across the atlas':atlas.directory.slices.get(def.topic)?.label}</small>
          <p>{def.copy.startsWith(general.responsibility+' ')?def.copy.slice(general.responsibility.length+1):def.copy}</p>
          <Citations sources={def.sources}/>
        </div>)}
        <Artifacts id={general.id}/>
      </section>
      <ProgramLinks id={general.id}/>
      {others.length>0&&<FindUse others={others} choose={topic=>show(topic,true)}/>}
      {terms.length>0&&<section className="entry-copy">
        <h3>Related terms</h3>
        {terms.map(({term,topic})=><div key={term.id}>
          <button className="text-link" type="button" onClick={()=>{
            if(atlas.indexed.has(term.id))dispatch({type:'select',id:term.id});
            else dispatch({type:'topic',id:topic,selectedId:term.id,pane:'context'});
            focusAfterOpen('context');
          }}>{term.term}<Icon name="next" size={15}/></button>
          <p>{term.definition}</p>
        </div>)}
      </section>}
    </div>
  </article>;
}
