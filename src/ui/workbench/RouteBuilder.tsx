import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { atlasFor,type Component } from '../../domain/atlas.ts';
import { connections,type Hop } from '../../domain/connections.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import { beginRoute,extendRoute,matchingBranches,maxRoute,moveAlong,routeState,type RouteDraft } from '../../domain/route-draft.ts';
import { BreakableName } from './BreakableName';
import { Dialog } from './Controls';
import { focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { symbols,layerLabels } from './labels';
import { Machine } from './Machine';
import { RouteSaves } from './RouteSaves';
import { RoutePlayer } from './RoutePlayer';
import { useBench } from './session';
import '../styles/route-builder.css';

type Props={draft:RouteDraft;change(value:RouteDraft):void;close():void;automatic():void};
type Inspect=(topic:string,id:string,where:'map'|'evidence'|'inspect')=>void;

function Place({node,topic,visit}:{node:Component;topic:string;visit:Inspect}){
  return <button className="draft-place" type="button" data-place={node.id} data-layer={node.layer}
    aria-label={'Inspect '+node.title} title={node.title} onClick={()=>visit(topic,node.id,'inspect')}>
    <Machine type={node.componentType} glyph={symbols[node.componentType]}/>
    <b><BreakableName name={node.shortTitle}/></b>
    <small>{layerLabels[node.layer][0]}</small>
  </button>;
}

function Passage({hop,active,select}:{hop:Hop;active:boolean;select():void}){
  return <button type="button" className="draft-passage" data-reverse={hop.reverse} data-edge={hop.edge.id}
    aria-label={'Read link · '+hop.edge.label+(hop.reverse?' · reversed':'')} aria-pressed={active}
    onClick={select}>
    <small>{hop.edge.relationshipType.replaceAll('-',' ')}</small>
    <span aria-hidden="true"><Icon name="arrow" size={18}/></span>
    <small>{hop.reverse?'Reverse':'Forward'}</small>
  </button>;
}

function Details({item,visit}:{item:Hop;visit:Inspect}){
  const {atlas}=useBench();
  const {edge,topicId}=item;
  const topic=atlasFor(atlas,topicId);
  const note=connectionNote(topic.chapter,edge)||topic.events.find(e=>e.relationshipId===edge.id)?.summary
    ||topic.claimsFor(edge)[0]?.statement||edge.applicability.scenario;
  return <div className="draft-detail" data-published-link={edge.id}>
    <div><strong>{edge.label}</strong><small>{topic.label} · {edge.condition}</small></div>
    <p>{note}</p>
    <div className="bar">
      <span><BreakableName name={topic.node(edge.fromId).shortTitle}/> → <BreakableName name={topic.node(edge.toId).shortTitle}/></span>
      <div className="actions">
        <button type="button" onClick={()=>visit(topicId,edge.id,'map')}><Icon name="diagram" size={15}/>Map</button>
        <button type="button" onClick={()=>visit(topicId,edge.id,'evidence')}><Icon name="book" size={15}/>Sources</button>
      </div>
    </div>
  </div>;
}

export default function RouteBuilder({draft,change,automatic,close}:Props){
  const {atlas,dispatch}=useBench();
  const graph=useMemo(()=>connections(atlas.directory,draft.topic),[atlas.directory,draft.topic]);
  const {hops,topic,branches,id,remaining}=routeState(graph,draft);
  const options=matchingBranches(atlas.directory,branches,draft.filter);
  const first=options.find(hop=>hop.edge.id===draft.next)??options[0];
  const following=first?routeState(graph,{...draft,next:first.edge.id}).following:[];
  const second=following.find(hop=>hop.edge.id===draft.second)??following[0];
  const [reading,read]=useState('');
  const [playing,play]=useState(false);
  const current=[...hops,first,second].find(hop=>hop?.edge.id===reading)??first??hops.at(-1);
  const list=useRef<HTMLOListElement>(null);
  const animate=useRef<HTMLButtonElement>(null);
  const title=useRef<HTMLHeadingElement>(null);
  const detail=useRef<HTMLDivElement>(null);
  const returnTo=useRef<'title'|'playback'|null>(null);
  const position=Math.max(0,Math.min(draft.at,hops.length-1));
  useLayoutEffect(()=>{
    if(!playing&&list.current){
      const row=list.current.children[draft.cursor];
      if(row)list.current.scrollTop=row.getBoundingClientRect().bottom-list.current.getBoundingClientRect().bottom+list.current.scrollTop+4;
    }
  },[draft.cursor,playing]);
  // Move focus after rendering the new route, before the next key event.
  // Deferring until an animation frame can intercept a rapid Undo or Redo.
  useLayoutEffect(()=>{
    const target=returnTo.current;
    if(!target)return;
    returnTo.current=null;
    const element=target==='title'?title.current:animate.current;
    element?.focus({preventScroll:true});
    element?.scrollIntoView({block:'nearest'});
  });
  function showDetails(item:Hop){
    read(item.edge.id);
    if(window.matchMedia('(max-width:800px)').matches){
      detail.current?.focus({preventScroll:true});
      detail.current?.scrollIntoView({block:'nearest'});
    }
  }
  function update(value:RouteDraft,reveal=false){
    returnTo.current=reveal?'title':null;
    change(value);
    read('');
  }
  function redraw(direction:number){
    const value=moveAlong(graph,draft,draft.cursor+direction);
    if(value!==draft)update(value);
  }
  const inspect:Inspect=(topic,id,where)=>{
    close();
    dispatch({type:'topic',id:topic,selectedId:id,pane:where==='map'?'architecture':'context',tab:where==='evidence'?'Sources':'Overview'});
    if(where==='map')dispatch({type:'view',projection:'layer'});
    focusAfterOpen(where==='map'?'map':'context');
  };
  function leave(){
    returnTo.current='playback';
    play(false);
  }
  function option(hop:Hop){
    const {destination,edge,topicId,reverse}=hop;
    return <option key={edge.id} value={edge.id}>
      {reverse?'←':'→'} {destination.title} · {atlas.directory.slices.get(topicId)?.label} · {edge.label}
    </option>;
  }
  function append(both:boolean){
    if(!first)return;
    const built=extendRoute(graph,draft,first.edge.id,both?second?.edge.id:'');
    update(!both&&second?{...built,next:second.edge.id}:built,true);
  }
  const origin=atlas.node(draft.from);
  const tip=atlas.node(id);
  const topicName=atlas.directory.slices.get(draft.topic)?.label;
  const full=!remaining;
  const limited=draft.forward||draft.topicOnly||!!draft.filter;
  return <Dialog title="Build a route" close={playing?leave:close}>
    {playing&&hops.length?<RoutePlayer hops={hops} index={position} select={at=>change({...draft,at})} backLabel="Route builder"
      leave={leave} open={inspect}/>:
    <div className="route-builder">
      <div className="bar draft-bar">
        <button type="button" className="text-link" onClick={automatic}><Icon name="back" size={16}/>Shortest route</button>
        <div className="actions">
          <button type="button" aria-label="Undo link" aria-disabled={!hops.length} onClick={()=>redraw(-1)}><Icon name="back" size={16}/>Undo</button>
          <button type="button" aria-label="Redo link" aria-disabled={draft.cursor===draft.steps.length} onClick={()=>redraw(1)}>Redo<Icon name="next" size={16}/></button>
          <button type="button" aria-label="Start route over" title="Start route over" onClick={()=>update(beginRoute(draft.from,draft.topic))}><Icon name="reset" size={16}/></button>
        </div>
        <button type="button" ref={animate} className="watch-draft" disabled={!hops.length} onClick={()=>play(true)}>
          <Icon name="play" size={16}/>{position?'Resume at link '+(position+1):'View animation'}
        </button>
      </div>
      <div className="draft-grid">
        <div className="draft-steps">
          <div className="bar"><b>My route</b><span>{hops.length} / {maxRoute} links</span></div>
          <ol ref={list} aria-label="Chosen steps">
            <li data-layer={origin.layer}>
              <button type="button" onClick={()=>inspect(draft.topic,draft.from,'inspect')}>
                <Icon name={symbols[origin.componentType]} size={16}/><span><small>Start · {topicName}</small>{origin.title}</span>
              </button>
            </li>
            {hops.map((hop,index)=><li key={hop.edge.id} data-layer={hop.destination.layer}>
              <button type="button" data-step={hop.edge.id} data-reverse={hop.reverse} aria-pressed={current===hop}
                onClick={()=>showDetails(hop)}>
                <Icon name={hop.reverse?'back':'next'} size={16}/>
                <span><small>{index+1} · {atlas.directory.slices.get(hop.topicId)?.label}{hop.reverse?' · reverse':''}</small>
                  <BreakableName name={hop.destination.title}/></span>
              </button>
            </li>)}
          </ol>
          <small>Select a step for details and sources. Each component can appear once. Unsaved changes stay in this tab.</small>
          <RouteSaves hops={hops} close={close}/>
        </div>
        <div className="draft-stage">
          <div className="draft-from">
            <h3 ref={title} tabIndex={-1}>From <BreakableName name={tip.title}/></h3>
            <small role="status" aria-atomic="true">{hops.length} chosen · {options.length} next · {following.length} beyond</small>
          </div>
          {!full&&<>
            <div className="draft-filters">
              <input type="search" aria-label="Filter next links" placeholder="Find next link…" maxLength={100} autoComplete="off"
                value={draft.filter} onChange={e=>update({...draft,filter:e.target.value,second:''})}/>
              <label><input type="checkbox" checked={draft.forward} onChange={e=>update({...draft,forward:e.target.checked,second:''})}/>Forward only</label>
              <label title={'Stay in '+topicName}><input type="checkbox" checked={draft.topicOnly}
                onChange={e=>update({...draft,topicOnly:e.target.checked,second:''})}/>First map only</label>
            </div>
            <div className="draft-options">
              <label>Next link<select aria-label="Next link to add" value={first?.edge.id??''} title={first?.edge.label} disabled={!first}
                onChange={e=>update({...draft,next:e.target.value,second:''})}>
                {!first&&<option value="">No matches</option>}{options.map(option)}</select></label>
              <label>One link further<select aria-label="Following link" value={second?.edge.id??''} title={second?.edge.label} disabled={!second}
                onChange={e=>{
                  const after=following.find(h=>h.edge.id===e.target.value);
                  if(after){change({...draft,second:after.edge.id});read(after.edge.id);}
                }}>
                {!second&&<option value="">End of branch</option>}{following.map(option)}</select></label>
            </div>
          </>}
          {first?<div className="draft-preview" data-double={!!second}>
            <Place node={tip} topic={topic} visit={inspect}/>
            <Passage hop={first} active={current===first} select={()=>showDetails(first)}/>
            <Place node={first.destination} topic={first.topicId} visit={inspect}/>
            {second&&<><Passage hop={second} active={current===second} select={()=>showDetails(second)}/>
              <Place node={second.destination} topic={second.topicId} visit={inspect}/></>}
          </div>:<div className="box end-branch">
            <p>{full?'Route complete. Play the route or undo a step to try a different branch.':
              limited?'No unvisited neighbor matches these filters.':'Every neighbor is already on your route. Undo a step to try another branch.'}</p>
            {!full&&limited&&<button type="button" onClick={()=>update({...draft,forward:false,topicOnly:false,filter:''},true)}>Clear filters</button>}
          </div>}
          {first&&<div className="actions draft-add">
            <button type="button" className="primary" onClick={()=>append(false)}><Icon name="step" size={16}/>Add one link</button>
            {second&&<button type="button" onClick={()=>append(true)}><Icon name="route" size={16}/>Add both links</button>}
            <small>Preview · arrows keep their published direction</small>
          </div>}
          <div className="draft-information" tabIndex={-1} ref={detail}>
            {current&&<Details item={current} visit={inspect}/>}
          </div>
        </div>
      </div>
    </div>}
  </Dialog>;
}
