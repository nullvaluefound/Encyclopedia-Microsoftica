import { focusNextFrame } from './focus';
import type { Component, Entity } from '../../domain/atlas.ts';
import { Icon } from './Icon';
import { useMap } from './map-context';
import { layerLabels } from './labels';

export function OtherTopics({entity}:{entity:Entity}) {
  const {atlas,dispatch}=useMap();
  const id=atlas.componentOf(entity);
  if(!id)return null;
  const others=(atlas.directory.members.get(id) ?? []).filter(key=>key!==atlas.workflow.id);
  if(!others.length)return null;
  return <div className="also-in"><h3>Also in</h3><div className="actions">
    {others.map(key=><button type="button" key={key} onClick={()=>dispatch({type:'topic',id:key,selectedId:id,pane:'architecture'})}>
      {atlas.directory.slices.get(key)?.label}<Icon name="arrow" size={13}/></button>)}
  </div></div>;
}

export function QuickFacts({node}:{node:Component}) {
  const {atlas,active}=useMap();
  const at=atlas.events[active]?.componentId===node.id ? active : atlas.events.findIndex(e=>e.componentId===node.id);
  const claim=atlas.claimsFor(node)[0];
  const links=atlas.related(node.id);
  const aliases=node.aliases.filter((name,i,all)=>name.toLowerCase()!==node.title.toLowerCase()
    && all.findIndex(alias=>alias.toLowerCase()===name.toLowerCase())===i);
  return <>
    <div className="quick-facts">
      <h3>Quick facts</h3>
      <dl>
        <dt>Layer</dt><dd>{layerLabels[node.layer][0]} · {node.componentType.replaceAll('-',' ')}</dd>
        {aliases.length>0 && <><dt>Also called</dt><dd>{aliases.join(' · ')}</dd></>}
        <dt>In this map</dt><dd>{links.filter(e=>e.toId===node.id).length} in · {links.filter(e=>e.fromId===node.id).length} out</dd>
        <dt>In trace</dt><dd>{at<0?'Outside this trace':'Step '+(at+1)+' of '+atlas.events.length}
          {at===active&&<span className="at-step"> · Current</span>}</dd>
      </dl>
    </div>
    {claim && <div className="fact-role"><h3>Responsibility</h3><p>{claim.statement}</p></div>}
  </>;
}

export function MiniDiagram({node}:{node:Component}) {
  const {atlas,dispatch,active}=useMap();
  const edges=atlas.related(node.id);
  const at=atlas.events[active]?.componentId===node.id ? active : atlas.events.findIndex(e=>e.componentId===node.id);
  const before=edges.find(e=>e.id===atlas.events[at-1]?.relationshipId && e.toId===node.id)??edges.find(e=>e.toId===node.id);
  const after=edges.find(e=>e.id===atlas.events[at]?.relationshipId && e.fromId===node.id)??edges.find(e=>e.fromId===node.id);
  const neighbors=[before?.fromId,node.id,after?.toId].filter((id):id is string=>!!id);
  const links=[before,after].filter(link=>link!==undefined);
  if(neighbors.length<2) return null;
  return <div className="mini-diagram">
    <h3>Diagram preview</h3>
    <div className="mini-flow">{neighbors.map((id,i)=>{
      const item=atlas.node(id);
      const edge=links[i-1];
      return <div key={id+String(i)} data-layer={item.layer}>
        {edge && <span className="preview-wire" data-kind={edge.relationshipType} aria-hidden="true">
          <Icon name="next" size={14}/>
        </span>}
        <button type="button" aria-label={'Diagram · '+item.title} aria-pressed={id===node.id}
          onClick={()=>dispatch({type:'select',id})}>{item.shortTitle}</button>
      </div>;
    })}</div>
    <div className="mini-relationships">
      {links.map(edge=><button type="button" key={edge.id}
        title={atlas.node(edge.fromId).shortTitle+' → '+atlas.node(edge.toId).shortTitle+' · '+edge.label} aria-label={'Inspect link · '+edge.label}
        onClick={()=>dispatch({type:'select',id:edge.id})}>
        <span className="preview-from" data-layer={atlas.node(edge.fromId).layer}/>
        <span className="preview-action">{edge.relationshipType.replaceAll('-',' ')}</span>
        <span className="preview-to" data-layer={atlas.node(edge.toId).layer}/>
      </button>)}
    </div>
    <div className="diagram-actions">
    {at>=0 && <button type="button" className="inline-trace" onClick={()=>dispatch({type:'step',index:at,reveal:true})}>
      <Icon name="trace" size={16}/>Trace from step {at+1}
    </button>}
    <button type="button" className="open-diagram" onClick={()=>{
      dispatch({type:'view',projection:'graph'});
      dispatch({type:'reveal',id:node.id});
      focusNextFrame(()=>document.getElementById('architecture-workspace')?.focus());
    }}>Open full diagram<Icon name="next" size={15}/></button>
    </div>
  </div>;
}
