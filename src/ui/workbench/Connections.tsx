import { createContext, useContext, useMemo, useRef, useState } from 'react';
import type { Component } from '../../domain/atlas.ts';
import { connections, matchComponents } from '../../domain/connections.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import { Dialog } from './Controls';
import { BranchButton } from './BranchButton';
import { focusAfterOpen, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { layerLabels } from './labels';
import { RouteSaves } from './RouteSaves';
import { RoutePlayer } from './RoutePlayer';
import { useBench } from './session';
import { beginRoute, type RouteDraft } from '../../domain/route-draft.ts';

export const BuildRoute=createContext<((draft:RouteDraft)=>void)|undefined>(undefined);

export interface RouteChoice {
  topicId: string;
  start: string;
  finish: string;
  forward: boolean;
  at?: number;
}

export function Connections({ close, choice, change, resume }: {
  resume:(()=>void)|undefined;
  close(): void;
  choice: RouteChoice | undefined;
  change(value: RouteChoice): void;
}) {
  const { atlas, current, dispatch } = useBench();
  const build=useContext(BuildRoute);
  const topicId = choice?.topicId ?? atlas.workflow.id;
  const graph = useMemo(() => connections(atlas.directory, topicId), [atlas.directory, topicId]);
  const [editing, edit] = useState<'start'|'finish'|null>(null);
  const [text, type] = useState('');
  const [limit, show] = useState(12);
  const [playing,play]=useState(false);
  const animate=useRef<HTMLButtonElement>(null);
  const startId = atlas.componentOf(atlas.get(current.selectedId)) ?? atlas.startNode;
  const target = atlas.events.at(-1)?.componentId ?? atlas.startNode;
  const endpoints = choice ?? {
    topicId, start: startId, finish: target === startId ? atlas.events[0]?.componentId ?? target : target, forward: false,
  };
  const { start, finish, forward } = endpoints;
  const all = useMemo(() => graph.from(start), [graph,start]);
  const paths = useMemo(() => forward ? graph.from(start,true) : all, [all,forward,graph,start]);
  const matches = useMemo(() => matchComponents(graph.sorted,text), [graph,text]);
  const hops = paths.get(finish);
  const origin = atlas.node(start);
  const destination = atlas.node(finish);
  const picker = useRef<HTMLInputElement>(null);
  const first = useRef<HTMLButtonElement>(null);
  const last = useRef<HTMLButtonElement>(null);
  const source = useRef<HTMLButtonElement>(null);
  const result = useRef<HTMLOListElement>(null);
  function set(changes: Partial<RouteChoice>) {
    change({...endpoints,at:0,topicId:changes.start ? atlas.workflow.id : topicId,...changes});
    if(result.current) result.current.scrollTop=0;
  }
  function choose(id?: string) {
    if (id && editing) set({[editing]:id});
    edit(null);
    const ref=editing==='start'?first:last;
    focusNextFrame(()=>ref.current?.focus({preventScroll:true}));
  }
  function endpoint(node:Component, key:'start'|'finish') {
    const label=key==='start'?'From':'To';
    return <button type="button" className="endpoint" data-layer={node.layer} ref={key==='start'?first:last}
      aria-expanded={editing===key} aria-label={label+' · '+node.title} onClick={()=>{
        if(editing===key){choose();return;}
        edit(key);
        type('');
        show(12);
        focusNextFrame(()=>picker.current?.focus());
      }}>
      <span><small>{label} · {layerLabels[node.layer][0]}</small><b>{node.title}</b></span>
      <Icon name="caret" size={16}/>
    </button>;
  }
  function open(topic:string, id:string, evidence=false, at=endpoints.at??0, map=false) {
    change({...endpoints,at});
    close();
    dispatch({ type:'topic', id:topic, selectedId:id, pane:map?'architecture':'context', tab:evidence?'Sources':'Overview' });
    focusAfterOpen(map?'map':'context');
  }
  const size=new Set(hops?.map(item=>item.topicId)).size;
  const currentTitle=atlas.node(startId).shortTitle;
  const count=(n:number,label:string)=>String(n)+' '+label+(n===1?'':'s');
  const at=Math.min(endpoints.at??0,Math.max(0,(hops?.length??0)-1));
  function leave(){
    play(false);
    focusNextFrame(()=>{
      animate.current?.focus({preventScroll:true});
      animate.current?.scrollIntoView({block:'nearest'});
      const list=result.current;
      const item=list?.children[at+1];
      if(list&&item&&list.scrollHeight>list.clientHeight)list.scrollTop=item.getBoundingClientRect().top-list.getBoundingClientRect().top;
    });
  }
  return <Dialog title="Find a connection" close={playing?leave:editing?()=>choose():close}>
    {playing&&hops?.length?<RoutePlayer hops={hops} index={at} select={i=>change({...endpoints,at:i})} leave={leave}
      open={(topic,id,where,i)=>open(topic,id,where==='evidence',i,where==='map')}/>:
    <div className="connection-finder">
    <p>Follow the shortest chain of published links. Arrows keep their original direction. A study route can cross topics and does not describe a running system.</p>
    <div className="endpoints">
      {endpoint(origin,'start')}
      <button type="button" className="reverse" title="Reverse endpoints" aria-label="Reverse endpoints"
        onClick={()=>{edit(null);set({start:finish,finish:start});}}><Icon name="swap"/></button>
      {endpoint(destination,'finish')}
    </div>
    {editing ? <fieldset className="choose-end" aria-label="Edit route endpoint" onKeyDown={e=>{
      if(e.key==='Escape'){e.preventDefault();e.stopPropagation();choose();}
    }}>
      <div className="bar">
        <label>Choose {editing==='start'?'a starting component':'a destination'}
          <input type="search" ref={picker} autoComplete="off" spellCheck={false} maxLength={100}
            placeholder="Name, abbreviation or API" value={text} onChange={e=>{type(e.target.value);show(12);}}
            onKeyDown={e=>{
              if(e.key==='Enter' && matches[0]){e.preventDefault();choose(matches[0].id);}
              if(e.key==='ArrowDown'){e.preventDefault();source.current?.focus();}
            }}/>
        </label>
        <button type="button" className="text-link" onClick={()=>choose()}>Cancel</button>
      </div>
      <small role="status">{matches.length} of {graph.sorted.length} components · Enter selects the first match</small>
      {!matches.length && <p>No matching components. Try a shorter name or abbreviation.</p>}
      <div className="endpoint-choices">
        {matches.slice(0,limit).map((item,i)=><button type="button" key={item.id} ref={i===0?source:undefined}
          data-layer={item.layer} data-choice={item.id} aria-pressed={item.id===endpoints[editing]}
          onClick={()=>choose(item.id)}>
          <Icon name={layerLabels[item.layer][1]}/><span>{item.title}<small>{layerLabels[item.layer][0]} · {item.componentType.replaceAll('-',' ')}</small></span>
        </button>)}
        {matches.length>limit&&<button type="button" className="text-link" onClick={()=>{
          const next=limit;
          show(limit+24);
          focusNextFrame(()=>picker.current?.closest('.choose-end')?.querySelectorAll<HTMLButtonElement>('[data-choice]')[next]?.focus());
        }}>Show more</button>}
      </div>
    </fieldset> : <>
      <div className="bar route-options">
        <label><input type="checkbox" checked={forward} onChange={e=>set({forward:e.target.checked})}/>Follow arrows only</label>
        <BranchButton fromCurrent target={{component:start,topic:atlas.directory.members.get(start)?.includes(topicId)?topicId:
          atlas.directory.members.get(start)?.[0]??topicId}} close={close}/>
        {resume&&<button type="button" className="text-link" onClick={resume}><Icon name="route" size={16}/>Resume my route</button>}
        {build&&<button type="button" className="text-link" onClick={()=>{
          change(endpoints);
          const base=atlas.directory.members.get(start)?.includes(topicId)?topicId:atlas.directory.members.get(start)?.[0];
          if(base)build({...beginRoute(start,base,hops?.[0]?.edge.id),forward});
        }}><Icon name="route" size={16}/>{resume?'New route':'Build my route'}</button>}
        {start!==startId&&<button type="button" className="text-link" onClick={()=>set({start:startId})}>Start from {currentTitle}</button>}
      </div>
      <div className="route-total bar">
        <span role="status">
        {hops ? hops.length ? count(hops.length,'link')+' across '+count(size,'map') : 'Both endpoints are the same component.' :
          'No route follows all the arrows in this direction.'}
        </span>
        <RouteSaves hops={hops} close={close}/>
        {hops&&hops.length>0&&<button type="button" className="watch-route" ref={animate} aria-label="View route animation"
          onClick={()=>{change({...endpoints,at});play(true);}}>
          <Icon name="play" size={14}/>{at?'Resume at link '+(at+1):'View animation'}
        </button>}
      </div>
      {!hops && <div className="box">
        <p>Some links face the other way. You can read them in reverse with their original direction shown.</p>
        <button type="button" onClick={()=>set({forward:false})}>Allow reverse links</button>
      </div>}
      {hops && <ol className="route-list" ref={result} aria-label="Study route">
        <li><button type="button" className="waypoint" data-layer={origin.layer}
          onClick={()=>open(atlas.directory.members.get(start)?.includes(topicId) ? topicId :
            hops[0]?.topicId??atlas.directory.members.get(start)?.[0]??atlas.workflow.id,start)}>
          <Icon name={layerLabels[origin.layer][1]}/>{origin.title}<Icon name="arrow" size={14}/>
        </button></li>
        {hops.map(({topicId,edge,destination,reverse},i)=>{
          const slice=atlas.directory.slices.get(topicId);
          const note=connectionNote(slice?.chapter,edge);
          return <li key={edge.id} data-link-id={edge.id} data-reverse={reverse} data-progress={at>0&&i===at}>
            <div className="study-link">
              <Icon name={reverse?'up':'down'} size={16}/>
              <div>
                <small>{slice?.label} · {reverse?'Read in reverse':'Forward'}</small>
                <button type="button" className="link-name" onClick={()=>open(topicId,edge.id,false,i)}>{edge.label}</button>
                <small>{atlas.node(edge.fromId).shortTitle} → {atlas.node(edge.toId).shortTitle} · {edge.relationshipType.replaceAll('-',' ')}</small>
                {note && <p>{note}</p>}
              </div>
              <button type="button" className="text-link route-source" title="Sources"
                aria-label={'Sources for '+edge.label} onClick={()=>open(topicId,edge.id,true,i)}><Icon name="book" size={17}/></button>
            </div>
            <button type="button" className="waypoint" data-layer={destination.layer} data-waypoint={destination.id}
              onClick={()=>open(topicId,destination.id,false,i)}>
              <Icon name={layerLabels[destination.layer][1]}/>{destination.title}<Icon name="arrow" size={14}/>
            </button>
          </li>;
        })}
      </ol>}
    </>}
    </div>}
  </Dialog>;
}
