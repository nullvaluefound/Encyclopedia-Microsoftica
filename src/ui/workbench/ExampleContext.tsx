import { useMemo, useState } from 'react';
import { componentEntry, type Appearance } from '../../domain/component-entry.ts';
import type { Component } from '../../domain/atlas.ts';
import { useBench } from './session';
import { Icon } from './Icon';
import { focusAfterOpen, focusNextFrame } from './focus';

function role(item:Appearance) {
  if(item.anchor===item.node.id)return 'Lab focus';
  return item.moments.length?'In trace':'Map only';
}

function otherExamples(uses:Appearance[],query:string){
  const terms=query.trim().toLowerCase().split(/\s+/);
  return uses.filter(item=>{
    const text=[item.call,item.label,item.helper?'helper':'',role(item)].join(' ').toLowerCase();
    return terms.every(word=>text.includes(word));
  });
}

function RelatedExamples({items,node,preview}:{items:Appearance[];node:Component;preview(topic:string):void}) {
  const {atlas,state}=useBench();
  const [query,filter]=useState('');
  const [limit,more]=useState(5);
  if(!items.length)return null;
  const matches=otherExamples(items,query);
  return <details className="other-examples">
    <summary>Other examples with {node.shortTitle} · {items.length}</summary>
    {items.length>5&&<label>Filter examples
      <input type="search" placeholder="Call, topic or role" value={query} maxLength={100}
        onChange={e=>{filter(e.currentTarget.value);more(5);}}/>
    </label>}
    <div className="example-list">
      {matches.slice(0,limit).map(item=>{
        const buffer=state.buffers[item.topic];
        const edited=buffer&&buffer.draft!==atlas.directory.slices.get(item.topic)?.examples[buffer.exampleId];
        return <button type="button" key={item.topic} data-code-topic={item.topic} onClick={()=>preview(item.topic)}>
          <span><b>{item.call}</b>
            <small>{item.label} · {role(item)}{item.helper?' · Teaching helper':''}{edited?' · Edited':''}</small>
          </span>
          <Icon name="next" size={15}/>
        </button>;
      })}
      {!matches.length&&<p role="status">No matching example. Try another call or clear the filter.</p>}
      {matches.length>limit&&<button type="button" className="text-link" onClick={()=>more(limit+5)}>
        Show more · {matches.length-limit} remaining
      </button>}
    </div>
  </details>;
}

export function ExampleContext({node,preview}:{node:Component;preview(topic:string):void}) {
  const {atlas,current,dispatch}=useBench();
  const entry=useMemo(()=>componentEntry(atlas,node.id),[atlas,node.id]);
  const example=entry.current;
  const choices=example.moments;
  const [position,choose]=useState(()=>Math.max(0,choices.findIndex(m=>m.event.id===current.traceId)));
  const moment=choices[position];
  const link=example.links[position];
  const call=atlas.node(example.anchor);
  const others=entry.uses.slice(1).sort((a,b)=>Number(b.anchor===node.id)-Number(a.anchor===node.id)
    ||Number(b.moments.length>0)-Number(a.moments.length>0));
  function inspect(id:string,sources=false){
    dispatch({type:'select',id,sources});
    focusAfterOpen('context');
  }
  function go(step:number){
    dispatch({type:'step',index:step-1,reveal:true});
    focusNextFrame(()=>document.querySelector<HTMLButtonElement>('#workpad [data-action=trace]')?.focus());
  }
  const options=choices.length?choices.map(m=>'Step '+m.step+' · '+m.event.title):
    example.links.map(l=>(l.incoming?'From ':'To ')+l.other.title+' · '+l.edge.label);
  return <>
    <section className="example-context" aria-label="Component in this example" data-layer={node.layer}>
      <div className="example-relation"><Icon name={moment?'trace':'diagram'} size={15}/>
        <b>{example.call}</b><small>{role(example)}</small>
      </div>
      {options.length>1&&<select aria-label={moment?'Visit in this example':'Connection in this example'}
        value={position} onChange={e=>choose(Number(e.currentTarget.value))}>
        {options.map((text,index)=><option value={index} key={text}>{text}</option>)}
      </select>}
      {moment?<><p>{moment.event.summary}</p>
        <div className="actions">
          <button type="button" onClick={()=>go(moment.step)}><Icon name="trace" size={15}/>Trace step {moment.step}</button>
          <button type="button" className="text-link" onClick={()=>inspect(moment.event.id,true)}>Step evidence</button>
        </div>
      </>:link&&<>
        <small>The lab focuses on {call.shortTitle}. {node.shortTitle} is outside its reference trace.</small>
        <p>{link.note}</p>
        <button type="button" className="text-link" onClick={()=>inspect(link.edge.id)}>
          {atlas.node(link.edge.fromId).shortTitle} → {atlas.node(link.edge.toId).shortTitle}
          <Icon name="next" size={15}/>
        </button>
      </>}
    </section>
    <RelatedExamples items={others} node={node} preview={preview}/>
  </>;
}
