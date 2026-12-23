import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { anchorable, title } from '../../domain/atlas.ts';
import { library, findSaved, canRelink, type SavedScope, type Collection } from '../../domain/library.ts';
import { libraryBytes, libraryBudget, maxArtifacts } from '../../domain/learning.ts';
import { reading } from '../../domain/reference.ts';
import { StoryTarget } from './RelatedStories';
import { Icon } from './Icon';
import { RouteReplay } from './RouteReplay';
import { dialogOpener, focusAfterOpen, focusNextFrame } from './focus';
import { useBench } from './session';
import { GuideButton } from './GuideButton';

const size=8;
export function Saved({page,close,scope,routeList}:{page:Collection;close():void;scope?:SavedScope;routeList?:string}){
  const {atlas,state,current,dispatch}=useBench();
  const {artifacts}=state.study;
  const openStory=useContext(StoryTarget);
  const input=useRef<HTMLInputElement>(null);
  const cancel=useRef<HTMLButtonElement>(null);
  const trigger=useRef<HTMLButtonElement>(null);
  const top=useRef<HTMLParagraphElement>(null);
  const [view,watch]=useState('');
  const [confirmMove,setMove]=useState('');
  const [query,search]=useState('');
  const [kind,choose]=useState('');
  const [topic,restrict]=useState('');
  const [byName,sort]=useState(false);
  const [index,go]=useState(0);
  const [removing,remove]=useState('');
  const data=useMemo(()=>library(atlas,routeList?
    Object.fromEntries(Object.entries(artifacts).filter(([,item])=>item.walk)):artifacts,scope),[atlas,artifacts,scope,routeList]);
  const playing=data.entries.find(row=>row.id===view)?.route;
  const used=useMemo(()=>libraryBytes(artifacts),[artifacts]);
  const budget=libraryBudget(atlas);
  const items=findSaved(data,page,query,kind,topic,byName);
  const pages=Math.max(1,Math.ceil(items.length/size));
  const now=Math.min(pages-1,index);
  const first=now*size;
  const filtered=Boolean(topic||query||kind);
  const total=Object.keys(artifacts).length;
  const destinations=new Map<string,string>();
  const shown=items.slice(first,first+size);
  for(const {id,members} of shown){
    const dest=topic||(members.includes(atlas.workflow.id)?atlas.workflow.id:members[0]);
    if(dest)destinations.set(id,dest);
  }
  useEffect(()=>{
    if(removing)cancel.current?.focus();
    else if(trigger.current){
      if(trigger.current.isConnected)trigger.current.focus();
      else input.current?.focus();
      trigger.current=null;
    }
  },[removing]);
  function reset(){go(0);remove('');setMove('');trigger.current=null;}
  function clear(){reset();search('');choose('');restrict('');input.current?.focus();}
  function change(to:number){
    reset();go(to);
    top.current?.focus({preventScroll:true});
    top.current?.scrollIntoView({block:'nearest'});
  }
  return <section className="saved-library" aria-label="Personal library">
    {playing&&<RouteReplay id={view} route={playing} start={Math.max(0,playing.hops.findIndex(h=>h.topicId===topic))}
      back={()=>watch('')} leave={close}/>}
    {scope&&<div className="saved-scope"><b>{scope.title}</b>
      <small>Shared components appear once. Choose a topic to open a specific use. Removing an item removes it from every path.</small>
    </div>}
    <div className="saved-metrics">
      <div><b>{total}</b> of {maxArtifacts(atlas)} items{scope||routeList?' overall':''}</div>
      <progress aria-label="Library space used" max={budget} value={used}/>
      <small>{Math.floor((budget-used)/1024)} KiB free</small>
    </div>
    {routeList?<p>Select a route to replay it, take private notes or make a study guide. Bookmarks also lists these routes.</p>:
      <p>Private learning notes are separate from the cited material.</p>}
    <input ref={input} type="search" value={query} placeholder="Search titles, topics and notes" aria-label="Find a saved item"
      onChange={e=>{reset();search(e.target.value);}}/>
    <div className="saved-filters">
      {!routeList&&<select aria-label="Saved item type" value={kind} onChange={e=>{reset();choose(e.target.value);}}>
        <option value="">All types</option>
        {data.kinds.map(type=><option key={type}>{type}</option>)}
      </select>}
      <select aria-label="Saved topic" value={topic} onChange={e=>{reset();restrict(e.target.value);}}>
        <option value="">All topics</option>
        {data.topics.map(t=><option key={t.id} value={t.id}>{t.label}</option>)}
      </select>
      <select aria-label="Saved item order" value={byName?'name':'last'} onChange={e=>{reset();sort(e.target.value==='name');}}>
        <option value="last">Last added</option><option value="name">A to Z</option>
      </select>
    </div>
    <div className="bar saved-count">
      <p role="status" ref={top} tabIndex={-1}>{items.length>size?(first+1)+'–'+Math.min(first+size,items.length)+' of ':''}
        {items.length} {items.length===1?'item':'items'}</p>
      {filtered&&<button type="button" className="text-link" onClick={clear}>Clear filters</button>}
    </div>
    {shown.some(entry=>entry.route||anchorable(entry.entity))&&
      <GuideButton label="Make guide from this page" selection={{
        title:scope?.title??'Saved selections',ids:shown.filter(entry=>entry.route||anchorable(entry.entity)).map(entry=>entry.id),topic,byId:destinations,
      }}/>}
    {!items.length&&(filtered?<p>No matches. Try another search.</p>:routeList?<p>Choose Save route after choosing at least one link.</p>:
      <p>{scope?'No saved items match these topics.':'Nothing saved yet.'} Choose Bookmark or Add note in an article, dossier, lesson, story or trace.</p>)}
    {shown.map(({id,item,caption,entity,target,route,members,topicNames})=>{
      const fallback=item.fallback&&atlas.directory.index.get(item.fallback);
      const relink=fallback&&!artifacts[fallback.id]?fallback:atlas.get(current.selectedId);
      const subject=destinations.get(id);
      const label=subject?atlas.directory.slices.get(subject)?.label:undefined;
      const other=members.length-1;
      return <article key={id} className="box saved-entry">
        {route?<div className="saved-walk">
          <button className="text-link saved-title" type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>watch(id))}>
            <Icon name="route" size={16}/>{caption}
          </button>
          <small>{route.info}{topic&&' · Open at '+label}</small>
          <div className="walk-ends">
            <span>{route.first.origin.shortTitle}</span>
            {route.hops.slice(0,4).map(h=><span key={h.edge.id} data-reverse={h.reverse}>
              {h.reverse?'← ':'→ '}{h.destination.shortTitle}</span>)}
            {route.hops.length>4&&<span>+{route.hops.length-4} more</span>}
          </div>
        </div>:entity?<>
          <button className="text-link saved-title" type="button" onClick={()=>{
            close();
            if(target&&openStory){
              openStory(target.story.id,target.place);
            }else if(target){
              dispatch({type:'topic',id:target.topic,selectedId:entity.id,pane:'trace'});
              focusNextFrame(()=>document.getElementById('workbench-content')?.focus({preventScroll:true}));
            }else if(entity.kind==='workflow'&&reading(atlas,id)){
              dispatch({type:'topic',id,route:'article'});
              focusAfterOpen('article');
            }else{
              if(entity.kind==='learning-step')dispatch({type:'lesson',id});
              else if(subject&&subject!==atlas.workflow.id)dispatch({type:'topic',id:subject,selectedId:id});
              else dispatch({type:'select',id});
              focusAfterOpen(entity.kind==='learning-step'?'lesson':'context');
            }
          }}>{item.bookmark&&<Icon name="bookmark" size={16}/>}{caption}</button>
          <small>{target?['Story step '+(target.place.index+1),target.branch].filter(Boolean).join(' · '):entity.kind==='workflow'?'article':entity.kind} · {label??entity.applicability.scenario}
            {members.length>1&&<span title={topicNames.join(' · ')}> +{other} more</span>}
          </small>
        </>:<>
          <p>{item.walk?'Route unavailable · A link has changed':'Former anchor unavailable'} · <code>{id}</code></p>
          {item.walk&&<details><summary>Original route</summary>
            <ol><li>{item.walk.origin}</li>{item.walk.links.map(([edge,to,reverse])=>
              <li key={edge}>{edge} · {reverse?'Reverse':'Forward'} · {to}</li>)}</ol>
            <p>Relinking moves the bookmark and note to one component and discards the old route.</p>
          </details>}
          {anchorable(relink)&&!artifacts[relink.id]?canRelink(atlas,artifacts,id,relink.id)?
            <div className="actions">
              {confirmMove===id&&<button type="button" onClick={()=>setMove('')}>Cancel move</button>}
              <button type="button" onClick={()=>{
                if(item.walk&&confirmMove!==id){setMove(id);return;}
                dispatch({type:'relink',id,destination:relink.id});clear();
              }}>{confirmMove===id?'Confirm move to ':'Relink to '}{title(relink)}</button>
            </div>:
            <p>Free some space in your library to relink this item.</p>:
            <p>Select an unsaved component to use as a new anchor.</p>}
        </>}
        {item.note&&<p className="note" dir="auto">{item.note}</p>}
        {removing===id&&<section aria-label={entity||route?'Remove saved item':'Remove former item'} className="warning">
          <p>Remove {item.walk?item.note?'this route and note':'this route':item.note&&item.bookmark?'this bookmark and note':item.note?'this note':'this bookmark'} permanently{scope?' from the entire library':''}?</p>
          <div className="actions">
            <button type="button" ref={cancel} onClick={()=>remove('')}>Cancel</button>
            <button type="button" className="danger" onClick={()=>{
              dispatch(item.walk?{type:'remove-route',id}:entity?{type:'artifact',id,note:'',toggle:item.bookmark}:{type:'remove-orphan',id});
              remove('');trigger.current=null;
              if(!items.some(row=>row.id!==id)){choose('');restrict('');}
              input.current?.focus();
            }}>Confirm removal</button>
          </div>
        </section>}
        <button type="button" hidden={removing===id} className="remove-saved" onClick={e=>{trigger.current=e.currentTarget;setMove('');remove(id);}}>
          {item.walk?'Remove route':entity?'Remove item':'Remove former item'}</button>
      </article>;
    })}
    {pages>1&&<div className="bar">
      <button type="button" onClick={()=>change(now-1)} disabled={!now}><Icon name="back" size={15}/>Previous</button>
      <small>{now+1} / {pages}</small>
      <button type="button" onClick={()=>change(now+1)} disabled={now+1===pages}>Next<Icon name="next" size={15}/></button>
    </div>}
  </section>;
}
