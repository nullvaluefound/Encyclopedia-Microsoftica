import {useEffect,useMemo,useRef,useState} from 'react';
import {callIndex,callNeighborhood,type CallIndex} from '../../application/call-index.ts';
import type {Program} from '../../domain/content/catalog-schema.ts';
import type {Execution} from '../../domain/simulation/program.ts';
import type {Range} from '../../domain/simulation/recognizer.ts';
import type {Component,Atlas} from '../../domain/atlas.ts';
import {useBench} from './session';
import {layerLabels,symbols} from './labels';
import {Icon} from './Icon';
import '../styles/call-map.css';

type Entry=CallIndex['entries'][number];
type Props={
  program:Program;run:Extract<Execution,{ok:true}>;at:number;line:number;
  go(index:number):void;pick(line:number):void;locate(range:Range):void;pause():void;
  inspect(id:string):void;
};

function References({atlas,ids,label}:{atlas:Atlas;ids:string[];label:string}){
  return <details className="call-map-references">
    <summary>{label} · {ids.length}</summary>
    {ids.map(id=>{
      const source=atlas.get(id);
      return source.kind==='source'&&<a key={id} href={source.url} target="_blank" rel="noreferrer">
        <Icon name="source" size={15}/><span>{source.title}<small>{source.locator}</small>
          <span className="sr"> (opens in new tab)</span></span>
      </a>;
    })}
  </details>;
}

function Part({node,main}:{node:Component;main:boolean}){
  return <div className="call-map-part" data-layer={node.layer} data-main={main}>
    <small><Icon name={symbols[node.componentType]} size={16}/>{layerLabels[node.layer][0]}</small>
    <b>{node.shortTitle}</b>
  </div>;
}

function Neighborhood({atlas,entry,inspect}:{atlas:Atlas;entry:Entry;inspect(id:string):void}){
  const [choice,choose]=useState(0);
  const [other,switchPart]=useState(false);
  const {node,links,steps}=callNeighborhood(atlas,entry.node.id);
  const route=links[choice]??links[0];
  if(!route)return null;
  const {edge,related,outgoing}=route;
  const detail=other?related:node;
  const from=outgoing?node:related,to=outgoing?related:node;
  const stepLabel=steps.length?'Trace step'+(steps.length===1?' ':'s ')+steps.join(', '):'Outside the trace';
  return <>
    <div className="call-map-topic">
      <b>{atlas.label}</b>
      <small>Reference map · {stepLabel}</small>
    </div>
    <div className="call-map-pair" key={edge.id} aria-hidden="true">
      <Part node={from} main={from.id===node.id}/>
      <div className="call-map-edge">
        <small>{edge.relationshipType.replaceAll('-',' ')}</small>
        <svg aria-hidden="true" width="90" height="18" viewBox="0 0 90 18" fill="none">
          <path d="M2 9H85m-7 -6 7 6 -7 6" stroke="currentColor" strokeWidth="1.75" />
          <circle cx="4" cy="9" r="3.5" fill="currentColor"/>
        </svg>
      </div>
      <Part node={to} main={to.id===node.id}/>
    </div>
    <span className="sr">{from.title} {edge.relationshipType.replaceAll('-',' ')} {to.title}</span>
    <div className="call-map-choice">
      <label>Link {choice+1} of {links.length}
        <select value={choice} aria-label="Reference link" onChange={e=>{
          choose(Number(e.currentTarget.value));switchPart(false);
        }}>
          {links.map(({edge,related,outgoing},i)=><option key={edge.id} value={i}>
            {i+1} · {outgoing?'To':'From'} {related.shortTitle}
          </option>)}
        </select>
      </label>
      {links.length>1&&<button type="button" title="Next reference link" aria-label="Next reference link"
        onClick={()=>{choose((choice+1)%links.length);switchPart(false);}}><Icon name="next"/></button>}
    </div>
    <p className="call-map-condition"><b>{edge.label}</b> · {edge.condition}</p>
    <div className="call-map-detail" data-layer={detail.layer}>
      <small>{other?'Other end':'Call component'} · {detail.epistemicLabel} · {detail.componentType.replaceAll('-',' ')}</small>
      <strong>{detail.title}</strong>
      <p>{detail.responsibility}</p>
      <div className="call-map-actions">
        <button type="button" onClick={()=>switchPart(!other)} aria-pressed={other}>
          <Icon name="swap" size={15}/>{other?'Call component':'Other end'}</button>
        <button type="button" onClick={()=>inspect(detail.id)}><Icon name="layers" size={16}/>Open on map</button>
      </div>
    </div>
    <div className="call-map-proof">
      <References atlas={atlas} ids={entry.call.sources.map(s=>'source.atlas.'+s)} label="Call sources"/>
      <References atlas={atlas} ids={detail.sourceIds} label="Component sources"/>
      <References atlas={atlas} ids={edge.sourceIds} label="Link sources"/>
    </div>
    <small>The link comes from the topic’s teaching map. It can describe a different example. The line numbers above follow your own program.</small>
  </>;
}

export function CallMap({program,run,at,line,go,pick,locate,pause,inspect}:Props){
  const {atlas:root}=useBench();
  const {atlas,entries}=useMemo(()=>callIndex(root,program,run),[root,program,run]);
  const strip=useRef<HTMLFieldSetElement>(null);
  const entry=entries.find(c=>c.range.line===line)??entries[at]??entries[0];
  useEffect(()=>{
    const row=strip.current;
    const active=entry&&row?.querySelectorAll<HTMLButtonElement>('button')[entry.index];
    if(!row||!active)return;
    const x=active.offsetLeft,y=x+active.offsetWidth;
    if(x<row.scrollLeft)row.scrollLeft=x-4;
    if(y>row.scrollLeft+row.clientWidth)row.scrollLeft=y-row.clientWidth+4;
  },[entry]);
  if(!entry)return null;
  const {range,frame,node,call,index}=entry;
  const active=index===at;
  const silent=frame?.kind==='stopped'||!frame;
  const status=!frame?'Unreached':active?(frame.kind==='stopped'?'Stopped':'Step '+(at+1)):'Preview';
  const remaining=entries.length-run.timeline.length;
  return <section className="call-map" aria-label="Architecture by line" onFocusCapture={pause} onPointerDownCapture={pause}>
    <fieldset className="call-map-strip" ref={strip} aria-label="Program lines">
      {entries.map(e=><button type="button" key={e.range.line} data-used={!!e.frame}
        data-stopped={e.frame?.kind==='stopped'} aria-current={e.index===index?'step':undefined}
        aria-label={'Line '+e.range.line+' · '+e.call.name+' · '+e.node.title+
          (!e.frame?' · Unreached':e.frame.kind==='stopped'?' · Stopped':'')}
        title={e.call.label+' · '+e.node.title}
        onClick={()=>pick(e.range.line)}>
        <b>{e.range.line}</b>
        <Icon name={!e.frame?'conditional':e.frame.kind==='stopped'?'close':symbols[e.node.componentType]} size={14}/>
      </button>)}
    </fieldset>
    {remaining>0&&<small className="call-map-stop">Stop at line {run.timeline.at(-1)?.range.line} · {remaining} skipped {remaining===1?'line':'lines'} with dashed borders</small>}
    <div className="call-map-binding" data-layer={node.layer} data-stop={silent} role="status" aria-atomic="true">
      <small>{status} · Line {range.line} · {call.label}</small>
      <code>{call.name}</code>
      <strong><Icon name={symbols[node.componentType]} size={17}/>{node.title}</strong>
      {active&&frame&&<span>{frame.answer}</span>}
      {!frame&&<span>Stopped at line {run.timeline.at(-1)?.range.line}. This call has no result.</span>}
    </div>
    <div className="call-map-actions">
      <button type="button" onClick={()=>locate(range)}><Icon name="code" size={16}/>Edit line {range.line}</button>
      {frame&&!active&&<button type="button" onClick={()=>go(index)}>
        <Icon name="step" size={15}/>Step to line {range.line}</button>}
      {!active&&at>=0&&<button type="button" onClick={()=>{
        const current=entries[at];
        if(current)pick(current.range.line);
        strip.current?.querySelectorAll('button')[at]?.focus({preventScroll:true});
      }}>Follow step</button>}
    </div>
    <Neighborhood key={range.line+'-'+node.id} entry={entry} atlas={atlas} inspect={inspect}/>
  </section>;
}
