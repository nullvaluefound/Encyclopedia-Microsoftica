import { focusNextFrame } from './focus';
import { useLayoutEffect, useRef, useState } from 'react';
import { reduce, start, type Intent } from '../../application/workbench.ts';
import { hashFor, navigationMode } from '../../application/navigation.ts';
import type { Environment } from '../../application/ports.ts';
import { project, title, type Atlas } from '../../domain/atlas.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import type { Context } from '../../domain/learning.ts';
import { Diagram, CompactLayers } from './Diagram';
import { Layers, Outline } from './LayerMap';
import { Icon } from './Icon';
import { layerLabels } from './labels';
import { MapProvider, useMap } from './map-context';

function MapSurface(){
  const {atlas,current,dispatch}=useMap();
  const picture=project(atlas,current);
  const inspect=(id:string)=>dispatch({type:'select',id,preservePane:true});
  const compact=window.matchMedia('(max-width:700px)').matches;
  return <section className="surface architecture" data-style={atlas.chapter?'overview':'classic'} aria-label="Opening map">
    <div className="opening-title"><Icon name="layers"/><b>{atlas.workflow.title}</b></div>
    <div className="projections" data-mode="auto">
      {compact&&!atlas.chapter?<div className="semantic"><Outline projection={picture}/></div>:
      <div className="visual">
        {atlas.chapter ? compact ? <CompactLayers projection={picture} inspect={inspect}/> :
          <Diagram projection={picture} inspect={inspect}/> : <Layers projection={picture}/>}
      </div>}
    </div>
  </section>;
}

function Detail(){
  const {atlas,current}=useMap();
  const item=atlas.get(current.selectedId);
  const body=item.kind==='component'?item.responsibility:item.kind==='relationship'?
    connectionNote(atlas.chapter,item)??atlas.events.find(ev=>ev.relationshipId===item.id)?.summary:item.applicability.scenario;
  const article=atlas.directory.catalog?.articles[atlas.workflow.id.slice(9)];
  return <aside className="surface opening-detail" aria-label="Component reading">
    <div data-layer={item.kind==='component'?item.layer:undefined}>
      <span className="eyebrow">{item.kind==='component'?layerLabels[item.layer][0]:item.kind}</span>
      <h2 id="dossier-title" tabIndex={-1}>{title(item)}</h2>
      {item.kind==='relationship'&&<b>{atlas.node(item.fromId).shortTitle} → {atlas.node(item.toId).shortTitle}</b>}
      <p>{body}</p>
      {item.kind==='component'&&atlas.claimsFor(item).slice(0,1).map(claim=><p key={claim.id}>{claim.statement}</p>)}
      {current.tab==='Sources'&&'sourceIds' in item&&item.sourceIds.map(id=><small key={id}>{title(atlas.get(id))}</small>)}
    </div>
    {article&&<div><h3>{article.question}</h3><p>{article.context}</p></div>}
  </aside>;
}

type OpeningProps={
  atlas:Atlas;
  navigation:Pick<Environment,'readHash'|'changeHash'|'onHash'>;
  address:string;
  select(context:Context|undefined):void;
};

export function Opening({atlas,navigation,address,select}:OpeningProps){
  const [state,update]=useState(()=>start(atlas,undefined,window.matchMedia('(prefers-reduced-motion: reduce)').matches));
  const current=state.study.context;
  const [entry]=useState(current);
  const active=atlas.workflow.eventIds.indexOf(current.traceId);
  const first=useRef(true);
  const expected=useRef(address);
  useLayoutEffect(()=>navigation.onHash((hash,context)=>{
    // This small edition only owns entries it created. A fresh deep link
    // belongs to the full catalog and supersedes any pending map choice.
    if(!context){select(undefined);return;}
    expected.current=hash;
    update(before=>reduce(atlas,before,{type:'history',context}));
    select(context);
  }),[atlas,navigation,select]);
  function dispatch(action:Intent) {
    if(!['select','step'].includes(action.type)||navigation.readHash()!==expected.current)return;
    if(action.type==='select'&&window.matchMedia('(width < 1199.5px)').matches){
      action={...action,preservePane:false};
      focusNextFrame(()=>{
        const heading=document.querySelector<HTMLElement>('.opening-detail h2');
        heading?.focus({preventScroll:true});
        heading?.scrollIntoView({block:'center'});
      });
    }
    const next=reduce(atlas,state,action);
    if(first.current){
      navigation.changeHash(address,current,'replace');
      first.current=false;
    }
    const view=next.study.context;
    navigation.changeHash(hashFor(atlas,view),view,navigationMode(current,view,next.traceMovement));
    expected.current=navigation.readHash();
    update(next);
    select(view);
  }
  return <MapProvider value={{atlas,current,state,dispatch,active,landing:entry===current}}>
    <div className="opening shell" data-pane={current.pane} data-reduced={state.reduced}>
      <header className="global-header">
        <div className="brand"><img src={`${import.meta.env.BASE_URL}atlas.svg`} width="30" height="30" alt=""/>{import.meta.env.MODE==='pages'?<span><small>Encyclopedia</small><b>Micro</b>softica</span>:<span><b>Micro</b>softica</span>}</div>
        <span role="status">Checking the full index…</span>
      </header>
      <nav className="rail" aria-label="Steps in this map">
        <div className="opening-title"><Icon name="trace"/>Trace</div>
        <ol>{atlas.events.map((event,i)=><li key={event.id}>
          <button type="button" aria-current={active===i?'step':undefined}
            onClick={()=>dispatch({type:'step',index:i})}><span>{i+1}</span>{atlas.node(event.componentId).shortTitle}</button>
        </li>)}</ol>
      </nav>
      <div className="context-strip"><b>{atlas.label}</b><span>Select a component to read its role.</span></div>
      <main id="opening-map" tabIndex={-1}>
        <MapSurface/>
        <Detail/>
        <section className="surface opening-step" aria-label="Trace step">
          <small>Teaching sequence · Step {active+1} of {atlas.events.length}</small>
          <h3>{atlas.events[active]?.title}</h3>
          <p>{atlas.events[active]?.summary}</p>
        </section>
      </main>
    </div>
  </MapProvider>;
}
