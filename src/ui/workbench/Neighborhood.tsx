import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { BuildRoute } from './Connections';
import { BranchButton } from './BranchButton';
import { beginRoute } from '../../domain/route-draft.ts';
import { createPortal } from 'react-dom';
import type { Component } from '../../domain/atlas.ts';
import { branches, connections, type Branch, type Hop } from '../../domain/connections.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import { Dialog } from './Controls';
import { focusAfterOpen, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { layerLabels, symbols } from './labels';
import { Machine } from './Machine';
import { BreakableName } from './BreakableName';
import { useBench } from './session';

type Focus={id:string;topic:string};
type Point=Focus & {filter:string;scope:string;link:string};
type Visit=(target:Focus,view:'map'|'evidence'|'context')=>void;

function start(node:Focus):Point {
  return {...node,filter:'',scope:'',link:''};
}

function Sides({rows,incoming,selected,select,follow}:{rows:Branch[];incoming:boolean;selected:Hop|undefined;
  select(hop:Hop):void;follow(node:Focus):void}) {
  const active=selected?rows.findIndex(row=>row.links.includes(selected)):-1;
  const [offset,page]=useState(0);
  const last=Math.max(0,3*Math.floor((rows.length-1)/3));
  const start=Math.min(offset,last);
  useLayoutEffect(()=>{
    page(active>=0?3*Math.floor(active/3):0);
  },[active]);
  const label=incoming?'Incoming':'Outgoing';
  return <section className="branch-side" data-incoming={incoming} aria-label={label+' components'}>
    <div className="bar branch-pages">
      <h3>{label}<small aria-live="polite">{last?start+1+'–'+Math.min(start+3,rows.length)+' / '+rows.length:rows.length}</small></h3>
      {!!last&&<div className="actions">
        <button type="button" aria-disabled={!start} aria-label={'Previous '+label.toLowerCase()+' neighbors'}
          onClick={()=>{if(start)page(start-3);}}><Icon name="back" size={15}/></button>
        <button type="button" aria-disabled={start===last} aria-label={'Next '+label.toLowerCase()+' neighbors'}
          onClick={()=>{if(start!==last)page(start+3);}}><Icon name="next" size={15}/></button>
      </div>}
    </div>
    {!rows.length?<p>None in this view</p>:<ol start={start+1}>
      {rows.slice(start,start+3).map(({component,links})=>{
        const first=links[0];
        if(!first)return null;
        const focused=links.find(link=>link.edge.id===selected?.edge.id);
        const hop=focused??first;
        return <li key={component.id} data-layer={component.layer}>
          <button type="button" className="neighbor" data-neighbor={component.id} aria-pressed={!!focused}
            onClick={()=>select(hop)}>
            <Icon name={symbols[component.componentType]} size={18}/>
            <span><b><BreakableName name={component.shortTitle}/></b>
              <small>{links.length>1?links.length+' links':hop.edge.relationshipType.replaceAll('-',' ')}</small></span>
          </button>
          <button type="button" className="follow" aria-label={'Center on '+component.title}
            title={'Center on '+component.title} onClick={()=>follow({id:component.id,topic:hop.topicId})}>
            <Icon name="graph" size={16}/>
          </button>
        </li>;
      })}
    </ol>}
  </section>;
}

function Explanation({group,link,choose,visit,follow,close}:{group:Branch;link:Hop;choose(link:Hop):void;visit:Visit;follow(node:Focus):void;close():void}){
  const build=useContext(BuildRoute);
  const {atlas}=useBench();
  const {edge,destination,topicId}=link;
  const slice=atlas.directory.slices.get(topicId);
  const note=connectionNote(slice?.chapter,edge);
  const source=atlas.node(edge.fromId);
  const target=atlas.node(edge.toId);
  const same={id:edge.id,topic:topicId};
  return <section className="link-reading" aria-label="Selected connection">
    <div className="bar">
      <span className="edge-caption"><b data-layer={source.layer}>{source.title}</b><Icon name="next" size={16}/>
        <b data-layer={target.layer}>{target.title}</b></span>
      {group.links.length>1&&<label><span className="sr">Choose a link</span>
        <select value={edge.id} onChange={e=>{
          const hop=group.links.find(item=>item.edge.id===e.target.value);
          if(hop)choose(hop);
        }}>
          {group.links.map(hop=><option key={hop.edge.id} value={hop.edge.id}>{atlas.directory.slices.get(hop.topicId)?.label} · {hop.edge.label}</option>)}
        </select></label>}
    </div>
    <h3>{edge.label}</h3>
    <p>{note??edge.applicability.scenario}</p>
    <small>{slice?.label} · {edge.epistemicLabel} · {edge.condition}</small>
    <div className="actions">
      <button type="button" className="primary" onClick={()=>follow({id:destination.id,topic:topicId})}>
        <Icon name="graph" size={16}/>Explore {destination.shortTitle}
      </button>
      <button type="button" onClick={()=>visit(same,'map')}><Icon name="diagram" size={16}/>Open in {slice?.label}</button>
      <button type="button" className="text-link" onClick={()=>visit(same,'evidence')}>
        <Icon name="book" size={16}/>Link evidence
      </button>
      {build&&<button type="button" className="text-link" onClick={()=>{
        close();
        build(beginRoute(link.origin.id,topicId,edge.id));
      }}><Icon name="route" size={16}/>Build from link</button>}
    </div>
  </section>;
}

function Center({node,open}:{node:Component;open():void}){
  return <section className="central-node" data-layer={node.layer} aria-label="Centered component">
    <Machine type={node.componentType} glyph={symbols[node.componentType]}/>
    <div><small>{layerLabels[node.layer][0]} · {node.componentType.replaceAll('-',' ')}</small>
      <button className="text-link" type="button" title="Open this component’s dossier" onClick={open}>
        {node.title}<Icon name="arrow" size={15}/></button>
    </div>
  </section>;
}

function Neighborhood({id,close}:{id:string;close():void}){
  const {atlas,dispatch}=useBench();
  const [point,set]=useState<Point>(()=>start({id,topic:atlas.workflow.id}));
  const [chain,remember]=useState<Point[]>([]);
  const [later,queue]=useState<Point[]>([]);
  const graph=useMemo(()=>connections(atlas.directory,point.topic),[atlas.directory,point.topic]);
  const node=atlas.node(point.id);
  const adjacent=graph.around(point.id);
  const {inputs,outputs,maps,count}=branches(atlas.directory,adjacent,point.filter,point.scope);
  const groups=[...outputs,...inputs];
  const selected=groups.find(g=>g.links.some(l=>l.edge.id===point.link))??groups[0];
  const link=selected?.links.find(item=>item.edge.id===point.link)??selected?.links[0];
  const heading=useRef<HTMLHeadingElement>(null);
  const root=useRef<HTMLDivElement>(null);
  const panel=useRef<HTMLDivElement>(null);
  const opening=chain.at(-1);
  const next=later[0];
  function center(item:Point){
    set(item);
    focusNextFrame(()=>{
      heading.current?.focus({preventScroll:true});
      const dialog=root.current?.closest('dialog');
      if(dialog)dialog.scrollTop=0;
    });
  }
  function follow(target:Focus){
    remember([...chain.slice(-99),point]);
    queue([]);
    center(start(target));
  }
  const visit:Visit=(target,view)=>{
    close();
    const pane=view==='map'?'architecture':'context';
    dispatch({type:'topic',id:target.topic,selectedId:target.id,pane,tab:view==='evidence'?'Sources':'Overview'});
    if(view==='map')dispatch({type:'view',projection:'layer'});
    focusAfterOpen(view==='map'?'map':'context');
  };
  function select(item:Hop,detail=true){
    set({...point,link:item.edge.id});
    if(detail&&window.matchMedia('(max-width:755px)').matches)focusNextFrame(()=>{
      panel.current?.focus({preventScroll:true});
      panel.current?.scrollIntoView({block:'nearest'});
    });
  }
  function filter(filter:string,scope:string){
    set({...point,filter,scope,link:''});
  }
  const topics=maps.length;
  const total=adjacent.length;
  return <div className="all-neighbors" ref={root}>
    <div className="branch-header">
      <div className="actions">
        <button type="button" aria-label="Previous component" title={opening?atlas.node(opening.id).title:'Previous component'}
          aria-disabled={!opening} onClick={()=>{
            if(!opening)return;
            remember(chain.slice(0,-1));queue([point,...later]);center(opening);
          }}><Icon name="back" size={16}/></button>
        <button type="button" aria-label="Next component" title={next?atlas.node(next.id).title:'Next component'}
          aria-disabled={!next} onClick={()=>{
            if(!next)return;
            remember([...chain,point]);queue(later.slice(1));center(next);
          }}><Icon name="next" size={16}/></button>
      </div>
      <div>
        <h3 ref={heading} tabIndex={-1}>{node.title}</h3>
        <small role="status">{count} of {total} {total===1?'link':'links'} · {topics} {topics===1?'topic':'topics'}</small>
      </div>
      <fieldset className="branch-search" aria-label="Filter neighboring components">
        <input type="search" placeholder="Filter connections…" aria-label="Filter connections" autoComplete="off" maxLength={120}
          value={point.filter} onChange={e=>filter(e.target.value,point.scope)}/>
        <select aria-label="Limit connections to topic" value={point.scope} onChange={event=>filter(point.filter,event.target.value)}>
          <option value="">All topics</option>
          {maps.map(([key,name])=><option key={key} value={key}>{name}</option>)}
        </select>
      </fieldset>
    </div>
    <div className="bar branch-extras">
      <small>Choose a neighbor to read the link. Its graph button centers the diagram there.</small>
      <BranchButton target={{component:node.id,topic:point.topic,...(link?{edge:link.edge.id}:{})}} close={close}/>
    </div>
    {count>0?<div className="branch-map" key={point.id+'/'+point.filter+'/'+point.scope} data-reverse={selected?.incoming}>
      <Center node={node} open={()=>visit(point,'context')}/>
      <fieldset className="branch-tabs" aria-label="Connection direction">
        {[inputs,outputs].map((rows,i)=>{
          const label=i===0?'Incoming':'Outgoing';
          const choice=rows[0]?.links[0];
          return <button key={label} type="button" disabled={!choice} aria-pressed={selected?.incoming===(i===0)}
            onClick={()=>{if(choice)select(choice,false);}}>
            {label} · {rows.length}
          </button>;
        })}
      </fieldset>
      <Sides rows={inputs} incoming={true} selected={link} select={select} follow={follow}/>
      <Sides rows={outputs} incoming={false} selected={link} select={select} follow={follow}/>
    </div>:<div className="box no-neighbors">
      <p>No connections match these filters.</p>
      <button type="button" onClick={()=>{filter('','');root.current?.querySelector('input')?.focus();}}>Clear filters</button>
    </div>}
    <div ref={panel} tabIndex={-1} className="neighbor-detail">
      {link&&selected&&<Explanation group={selected} link={link} choose={item=>select(item,false)} visit={visit} follow={follow} close={close}/>}
    </div>
  </div>;
}

export function NeighborhoodButton({id,compact=false}:{id:string;compact?:boolean}){
  const {atlas,dispatch}=useBench();
  const [node,choose]=useState('');
  const button=useRef<HTMLButtonElement>(null);
  const host=button.current?.closest('.shell');
  const name=atlas.node(id).shortTitle;
  return <>
    <button ref={button} type="button" className={compact?'near-component':'show-neighbors'}
      aria-label={'All connections for '+name} title="Explore connections across every topic" aria-haspopup="dialog"
      onClick={event=>{event.currentTarget.focus({preventScroll:true});dispatch({type:'pause'});choose(id);}}>
      <Icon name="graph" size={16}/>{compact?'Near '+name:'All connections'}<Icon name="arrow" size={14}/>
    </button>
    {node&&host&&createPortal(<Dialog title="All connections" close={()=>choose('')}>
      <Neighborhood id={node} close={()=>choose('')}/>
    </Dialog>,host)}
  </>;
}
