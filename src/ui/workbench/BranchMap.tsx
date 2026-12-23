import {useId, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {atlasFor} from '../../domain/atlas.ts';
import {connections, type Hop} from '../../domain/connections.ts';
import {connectionNote} from '../../domain/content/catalog.ts';
import {branchMap, focusPoint, fold, grow, inspectTree, nextBranches, prune, recall, recordChange, treeLayout, treeLimit,
  type BranchPoint, type Exploration, type Tree} from '../../domain/exploration.ts';
import {matchingBranches} from '../../domain/route-draft.ts';
import {BreakableName} from './BreakableName';
import {Dialog} from './Controls';
import { focusAfterOpen, focusNextFrame } from './focus';
import {Icon} from './Icon';
import {counted,layerLabels,symbols} from './labels';
import {RoutePlayer} from './RoutePlayer';
import {useBench} from './session';
import '../styles/branch-map.css';

type Visit=(topic:string,id:string,view:'map'|'inspect'|'evidence'|'entry')=>void;
type Chart=ReturnType<typeof branchMap>;
type Props={state:Exploration;change(state:Exploration):void;close():void};
function Canvas({chart,tree,tight,choose,activate,details,ordered}:{
  chart:Chart;tree:Tree;tight:boolean;choose(key:number):void;activate(key:number):void;details():void;ordered:boolean;
}){
  const {atlas}=useBench();
  const scroller=useRef<HTMLDivElement>(null);
  const pressed=useRef<{left:number;top:number;x:number;y:number}|undefined>(undefined);
  const help=useId();
  const view=treeLayout(chart,ordered,tight);
  const path=new Set(chart.line.map(p=>p.key));
  function move(node:BranchPoint,index:number,event:React.KeyboardEvent<HTMLButtonElement>){
    const {key}=event;
    if(key==='Enter'){event.preventDefault();details();return;}
    if(!['ArrowUp','ArrowDown','ArrowRight','ArrowLeft','Home','End'].includes(key))return;
    event.preventDefault();
    const {visible,children}=chart;
    if(key==='ArrowRight'&&(!children.has(node.key)||tree.folded.includes(node.key))){
      activate(node.key);
      return;
    }
    const next=key==='Home'?visible[0]:key==='End'?visible.at(-1):key==='ArrowRight'?children.get(node.key)?.[0]:
      key==='ArrowLeft'?chart.points.get(node.parent):visible[index+(key==='ArrowUp'?-1:1)];
    if(next)choose(next.key);
  }
  useLayoutEffect(()=>{
    const viewport=scroller.current;
    const target=viewport?.querySelector<HTMLButtonElement>('button[data-key="'+tree.selected+'"]');
    if(!target||!viewport)return;
    const margin=ordered?6:tight?8:12;
    const visible=()=> {
      const rect=target.getBoundingClientRect();
      const bounds=viewport.getBoundingClientRect();
      if(rect.left<bounds.left+margin||rect.right>bounds.left+viewport.clientWidth-margin){
        viewport.scrollLeft+=rect.left-bounds.left+(rect.width-viewport.clientWidth)/2;
      }
      if(rect.top<bounds.top+margin||rect.bottom>bounds.top+viewport.clientHeight-margin){
        viewport.scrollTop+=rect.top-bounds.top+(rect.height-viewport.clientHeight)/2;
      }
    };
    visible();
    const observer=new ResizeObserver(visible);
    observer.observe(viewport);
    return ()=>observer.disconnect();
  },[tree,tight,ordered]);
  return <div className="bt-board" ref={scroller} data-ordered={ordered} data-tight={tight}
    onPointerDown={e=>{
      if(e.pointerType!=='mouse'||e.button!==0||ordered||(e.target as Element).closest('button'))return;
      const el=e.currentTarget;
      if(e.clientX>=el.getBoundingClientRect().left+el.clientWidth||e.clientY>=el.getBoundingClientRect().top+el.clientHeight)return;
      pressed.current={x:e.clientX,y:e.clientY,left:el.scrollLeft,top:el.scrollTop};
      el.setPointerCapture(e.pointerId);
    }}
    onPointerMove={e=>{
      const start=pressed.current;
      if(!start||!e.currentTarget.hasPointerCapture(e.pointerId))return;
      e.currentTarget.scrollLeft=start.left+start.x-e.clientX;
      e.currentTarget.scrollTop=start.top+start.y-e.clientY;
    }} onLostPointerCapture={()=>{pressed.current=undefined}}>
    <span id={help} className="sr">Up and Down visit nodes. Left selects the parent. Right visits the first branch or adds links. Enter reads the selected node.</span>
    <ol aria-label="Expanded components" style={ordered?undefined:{width:view.width,height:view.height}}>
      {view.entries.map(({point,x,y,depth,index,reverse})=>{
        const node=atlas.node(point.component);
        const isSelected=tree.selected===point.key;
        const via=chart.incoming.get(point.key);
        const parent=via?via.origin.shortTitle:'';
        const label=via?via.edge.relationshipType.replaceAll('-',' '):'';
        const folded=tree.folded.includes(point.key);
        const amount=chart.children.get(point.key)?.length??0;
        const direction=reverse?'To ':'From ';
        const first=ordered&&via?direction+parent+' · '+label:folded?amount+' hidden':
          via?(reverse?'← ':'→ ')+label:'Start · '+layerLabels[node.layer][0];
        const topic=atlas.directory.slices.get(point.topic)?.label;
        const semantics=via?atlas.node(via.edge.fromId).title+' '+label+' '+atlas.node(via.edge.toId).title:'Start';
        return <li key={point.key} data-layer={node.layer} style={ordered?{paddingInlineStart:Math.min(depth,4)*10}:
          {left:x,top:y,width:view.card,height:view.nodeHeight}}>
          <button data-key={point.key} data-active={path.has(point.key)} data-node={point.component}
            title={node.title+' · '+semantics+' · '+topic} aria-pressed={isSelected} tabIndex={isSelected?0:-1} type="button"
            aria-label={node.title+' · '+semantics+' · '+topic+(reverse?' · followed in reverse':'')+
              (amount?' · '+amount+(folded?' hidden':' branches'):'')} aria-describedby={help}
            onClick={()=>isSelected?details():choose(point.key)}
            onKeyDown={e=>move(point,index,e)}>
            <span><Icon name={symbols[node.componentType]} size={16}/><b><BreakableName name={node.shortTitle}/></b></span>
            <small>{first}{ordered&&folded?' · '+amount+' hidden':''}</small>
            <small className="bt-topic">{topic}{ordered&&reverse?' · Reverse':''}</small>
          </button>
        </li>;
      })}
    </ol>
    {!ordered&&<svg width={view.width} height={view.height} aria-hidden="true" className="bt-links">
      {view.entries.filter(entry=>entry.point.parent).sort((a,b)=>Number(path.has(a.point.key))-Number(path.has(b.point.key))).map(entry=>
        <g key={entry.point.key} data-layer={atlas.node(entry.point.component).layer}
          data-path={path.has(entry.point.key)} data-reverse={entry.reverse}>
          <path d={entry.curve} fill="none" stroke="currentColor" strokeWidth={path.has(entry.point.key)?2.3:1.4}/>
          <path d={entry.arrow} fill="currentColor"/>
        </g>)}
    </svg>}
  </div>;
}

function Detail({chart,hop,visit}:{chart:Chart;hop?:Hop|undefined;visit:Visit}){
  const {atlas}=useBench();
  const node=atlas.node(chart.selected.component);
  const topic=atlasFor(atlas,hop?.topicId??chart.selected.topic);
  const edge=hop?.edge;
  const note=edge?(connectionNote(topic.chapter,edge)||topic.events.find(e=>e.relationshipId===edge.id)?.summary
    ||topic.claimsFor(edge)[0]?.statement||edge.applicability.scenario):node.responsibility;
  const from=edge&&atlas.node(edge.fromId);
  const to=edge&&atlas.node(edge.toId);
  return <div className="bt-reading" data-edge={edge?.id} data-point={node.id}>
    {from&&to?<div className="bt-order">
      <b data-layer={from.layer}>{from.shortTitle}</b><Icon name="arrow" size={16}/><b data-layer={to.layer}>{to.shortTitle}</b>
      {hop?.reverse&&<small>Followed in reverse</small>}
    </div>:<small>Starting component</small>}
    <h4>{edge?.label??node.title}</h4>
    <p>{note}</p>
    <small>{topic.label} · {edge?.epistemicLabel??node.epistemicLabel}{edge?' · '+edge.condition:''}</small>
    <div className="actions">
      <button type="button" onClick={()=>visit(topic.workflow.id,node.id,'entry')}><Icon name="blocks" size={15}/>Entry</button>
      <button type="button" onClick={()=>visit(topic.workflow.id,edge?.id??node.id,'map')}><Icon name="diagram" size={15}/>Map</button>
      <button type="button" onClick={()=>visit(topic.workflow.id,edge?.id??node.id,'evidence')}><Icon name="book" size={15}/>Sources</button>
    </div>
  </div>;
}

function Explorer({state,change,graph,animate,visit}:Props&{graph:ReturnType<typeof connections>;animate():void;visit:Visit}){
  const {atlas,current}=useBench();
  const {tree,past,future}=state;
  const {points,selected}=tree;
  const chart=branchMap(graph,tree);
  const target=chart.selected;
  const node=atlas.node(target.component);
  const [style,swap]=useState<'standard'|'compact'|'list'>('standard');
  const [narrow,resize]=useState(()=>window.matchMedia('(max-width:650px)').matches);
  const [query,type]=useState('');
  const [direction,direct]=useState('');
  const [offset,setOffset]=useState(0);
  const [notice,announce]=useState('');
  const viewport=useRef<HTMLDivElement>(null);
  const caption=useRef<HTMLHeadingElement>(null);
  const tools=useRef<HTMLHeadingElement>(null);
  const order=style==='list'||narrow;
  const matching=matchingBranches(atlas.directory,chart.options.map(item=>item.hop),query);
  const options=chart.options.filter(({hop})=>matching.includes(hop)&&(!direction||(direction==='in')===hop.reverse));
  const index=offset>=options.length?0:offset;
  const shown=options.slice(index,index+4);
  const capacity=treeLimit-points.length;
  const batch=nextBranches(options,capacity);
  const children=chart.children.get(selected)??[];
  const folded=tree.folded.includes(selected);
  const currentId=atlas.componentOf(atlas.get(current.selectedId))??atlas.startNode;

  useLayoutEffect(()=>{
    const mq=window.matchMedia('(max-width:650px)');
    const changed=()=>resize(mq.matches);
    mq.addEventListener('change',changed);
    return ()=>mq.removeEventListener('change',changed);
  },[]);
  function focusChart(){
    focusNextFrame(()=>{
      const active=viewport.current?.querySelector<HTMLButtonElement>('button[aria-pressed=true]');
      active?.focus({preventScroll:true});
      active?.scrollIntoView({block:'nearest',inline:'nearest'});
    });
  }
  function showDetail(){
    caption.current?.focus({preventScroll:true});
    caption.current?.scrollIntoView({block:'start'});
  }
  function resetFilters(){
    type('');direct('');setOffset(0);
  }
  function update(next:Tree,label:string,remember=true){
    if(next===tree)return;
    if(next.selected!==selected||next.points[0]!==points[0])resetFilters();
    change(remember?recordChange(state,next):{...state,tree:next});
    announce(label+' · '+counted(next.points.length,'node'));
    focusChart();
  }
  function choose(key:number){
    const point=chart.points.get(key);
    if(!point)return;
    update(focusPoint(tree,key),atlas.node(point.component).title,false);
  }
  function addMany(){
    if(folded){update(fold(tree),'Branches shown');return;}
    if(!batch.length){
      tools.current?.focus();
      announce(capacity?'No more matching links here. Try a different filter or node.':'Remove a branch to add more links.');
      return;
    }
    update(grow(graph,tree,batch,false),'Added '+batch.length);
  }
  function activate(key:number){
    if(key===selected)addMany();
  }
  function history(redo:boolean){
    const next=recall(state,redo);
    if(next===state)return;
    resetFilters();
    change(next);
    announce((redo?'Redone':'Undone')+' · '+counted(next.tree.points.length,'node'));
    focusChart();
  }
  function restart(id:string,topic:string){
    update(inspectTree(connections(atlas.directory,topic),id,topic),'Started at '+atlas.node(id).shortTitle);
  }
  return <div className="bt-explorer" data-ordered={order}>
    <div className="bt-toolbar">
      <div className="actions">
        <button type="button" disabled={!past.length} onClick={()=>history(false)} aria-label="Undo branch change" title="Undo branch change"><Icon name="back" size={16}/></button>
        <button type="button" disabled={!future.length} onClick={()=>history(true)} aria-label="Redo branch change" title="Redo branch change"><Icon name="next" size={16}/></button>
        {!narrow&&<select aria-label="Branch display" value={style} onChange={e=>swap(e.target.value as typeof style)}>
          <option value="standard">Diagram</option><option value="compact">Compact</option><option value="list">List</option>
        </select>}
        <button type="button" className="text-link" onClick={()=>restart(currentId,atlas.workflow.id)}>
          <Icon name="home" size={15}/><span>Start at <BreakableName name={atlas.node(currentId).shortTitle}/></span></button>
      </div>
      <small role="status">{notice||counted(points.length,'node')+' · '+counted(new Set(points.map(item=>item.topic)).size,'topic')}</small>
      <button type="button" disabled={!chart.hops.length} className="bt-watch" onClick={animate}>
        <Icon name="play" size={15}/>Animate path{chart.hops.length?' · '+chart.hops.length:''}
      </button>
    </div>
    <div className="bt-layout">
      <div className="bt-canvas" ref={viewport}>
        <Canvas chart={chart} tree={tree} tight={style==='compact'} choose={choose} activate={activate} details={showDetail} ordered={order}/>
        <div className="bt-controls">
          <button type="button" onClick={focusChart} aria-label="Locate selection" title="Locate selection"><Icon name="compass" size={17}/></button>
          <button type="button" onClick={showDetail}>Details</button>
          <button type="button" disabled={!children.length} onClick={()=>update(fold(tree),folded?'Branches shown':'Branches hidden')}>
            <Icon name={folded?'next':'caret'} size={14}/>{folded?'Expand':'Fold'}</button>
          <button type="button" disabled={!target.parent} onClick={()=>update(prune(tree),'Removed branch')}><Icon name="close" size={15}/>Remove branch</button>
        </div>
        <div className="bt-legend">
          <small>{order?'From and To describe each link relative to the parent. Choose a row twice for details.':
            'Drag to pan. Arrows keep the direction of each link. Dashes mark a link followed in reverse.'}</small>
          <small>Arrow keys move between nodes. Enter opens details. Resume from Find a connection.</small>
        </div>
      </div>
      <section className="bt-inspector" key={target.key+'/'+target.component+'/'+target.topic} aria-label="Branch controls">
        <div className="bt-picked" data-layer={node.layer}>
          <Icon name={symbols[node.componentType]} size={22}/>
          <div><small>{layerLabels[node.layer][0]} · {node.componentType.replaceAll('-',' ')}</small>
            <h3 tabIndex={-1} ref={caption}>{node.title}</h3></div>
          <button type="button" title="Start here" aria-label="Start here" disabled={selected===1} onClick={()=>restart(node.id,target.topic)}><Icon name="reset" size={16}/></button>
        </div>
        <Detail chart={chart} hop={chart.incoming.get(selected)} visit={visit}/>
        <div className="bt-tools">
          <h4 tabIndex={-1} ref={tools}>Links at {node.shortTitle}</h4>
          <button type="button" className="primary" disabled={!folded&&!batch.length} onClick={addMany}>
            {folded?'Expand':batch.length?'Add '+batch.length:'Add links'}<Icon name="graph" size={16}/>
          </button>
        </div>
        <div className="bt-filter">
          <input type="search" maxLength={100} autoComplete="off" aria-label="Filter branch links" placeholder="Find a link or topic…"
            value={query} onChange={e=>{type(e.currentTarget.value);setOffset(0);}}/>
          <select value={direction} aria-label="Branch direction" onChange={e=>{direct(e.currentTarget.value);setOffset(0);}}>
            <option value="">Both ways</option><option value="in">Incoming</option><option value="out">Outgoing</option>
          </select>
        </div>
        {!capacity&&<small>All {treeLimit} places are in use. Remove a branch or start at a component to make room.</small>}
        {options.length?<div className="bt-list">
          {shown.map(({hop,ancestor,attached})=>{
            const {edge,destination:to,reverse,topicId}=hop;
            const topic=atlas.directory.slices.get(topicId);
            const existing=ancestor??attached?.key;
            const verb=ancestor?'Back':attached?'Locate':'Add';
            return <button key={edge.id} type="button" data-choice={edge.id} data-layer={to.layer}
              data-reverse={reverse} disabled={!existing&&!capacity}
              aria-label={verb+' '+to.title+' · '+(reverse?'Incoming':'Outgoing')+' · '+edge.label+' · '+topic?.label}
              onClick={()=>existing?choose(existing):update(grow(graph,tree,[edge.id],true),'Added '+to.shortTitle)}>
              <Icon name={reverse?'back':'next'} size={16}/>
              <span><b><BreakableName name={to.shortTitle}/></b><small>{topic?.label} · {edge.label}</small></span>
              <strong>{verb}</strong>
            </button>;
          })}
        </div>:<div className="bt-empty">No matching links. <button type="button" onClick={resetFilters}>Clear filters</button></div>}
        <div className="bt-pages">
          <span aria-live="polite">{options.length?index+1+'–'+Math.min(index+4,options.length)+' of '+options.length:'0 links'}</span>
          {options.length>4&&<>
            <button type="button" aria-label="Previous branch links" aria-disabled={!index}
              onClick={()=>{if(index)setOffset(index-4)}}><Icon name="back"/></button>
            <button type="button" aria-label="Next branch links" aria-disabled={index+4>=options.length}
              onClick={()=>{if(index+4<options.length)setOffset(index+4)}}><Icon name="next"/></button>
          </>}
        </div>
      </section>
    </div>
  </div>;
}

export default function BranchMap({state,change,close}:Props){
  const {atlas,dispatch}=useBench();
  const [at,set]=useState<number|null>(null);
  const {tree}=state;
  const topic=tree.points[0]?.topic??atlas.workflow.id;
  const graph=useMemo(()=>connections(atlas.directory,topic),[atlas.directory,topic]);
  const play=at!==null?branchMap(graph,tree).hops:[];
  const visit:Visit=(id,selectedId,view)=>{
    close();
    const reading=view==='entry';
    dispatch({type:'topic',id,selectedId,route:reading?'component':'explore',
      pane:reading||view==='map'?'architecture':'context',tab:view==='evidence'?'Sources':'Overview'});
    if(view==='map')dispatch({type:'view',projection:'layer'});
    focusAfterOpen(reading?'component':view==='map'?'map':'context');
  };
  function leave(){
    set(null);
    focusNextFrame(()=>document.querySelector<HTMLButtonElement>('.bt-watch')?.focus());
  }
  return <Dialog title="Branch map" close={at===null?close:leave}>
    {at!==null&&play.length?<RoutePlayer hops={play} index={at} select={set} leave={leave} backLabel="Branch map" open={visit}/>:
      <Explorer state={state} graph={graph} change={change} close={close} animate={()=>set(0)} visit={visit}/>}
  </Dialog>;
}
