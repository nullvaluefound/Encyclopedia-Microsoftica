import { useLayoutEffect, useRef, useState } from 'react';
import { readingPath } from '../../domain/reading-path.ts';
import { Icon } from './Icon';
import { Conditions } from './Conditions';
import { dialogOpener, focusAfterOpen } from './focus';
import { layerLabels, symbols } from './labels';
import { jump } from './ReadingPlace';
import { useBench } from './session';
import '../styles/reading-diagram.css';

function PathPlot(){
  const {atlas,active,state,dispatch}=useBench();
  const viewport=useRef<HTMLDivElement>(null);
  const [available,resize]=useState(0);
  const {lanes,width,height,gutter,pitch,points,links}=readingPath(atlas,available);
  const xFocus=points[active]?.x;
  const currentLayer=points[active]?.node.layer;
  useLayoutEffect(()=>{
    const region=viewport.current;
    if(!region)return;
    const sync=()=>resize(region.clientWidth);
    sync();
    const observer=new ResizeObserver(sync);
    observer.observe(region);
    return ()=>observer.disconnect();
  },[]);
  // Pan only the plot. Turning a page or reading the explanation should
  // never scroll the whole article back to the running trace.
  useLayoutEffect(()=>{
    const region=viewport.current;
    if(!region||xFocus===undefined||!available)return;
    region.scrollLeft=xFocus-available/2;
  },[xFocus,available]);
  function choose(index:number){
    dispatch({type:'step',index});
  }
  return <div className="read-plot">
    <div className="read-lanes" aria-hidden="true" style={{paddingBlock:gutter}}>
      {lanes.map(layer=><div key={layer} style={{height:pitch}} data-layer={layer} data-on={currentLayer===layer}>
        <Icon size={16} name={layerLabels[layer][1]}/>{layerLabels[layer][0]}
      </div>)}
    </div>
    <div ref={viewport} className="read-columns">
      <div className="read-range" style={{width,height}}>
        <svg aria-hidden="true" width={width} height={height} fill="none">
          {lanes.map((layer,i)=><g key={layer} data-layer={layer} data-on={currentLayer===layer}>
            <rect y={gutter+i*pitch+1} width={width} height={pitch-2} fill="currentColor"/>
            <path d={'M0 '+(gutter+(i+.5)*pitch)+'h'+width} stroke="currentColor" opacity=".2" strokeDasharray="2 5"/>
          </g>)}
          {points.map(({x,node},i)=><path key={atlas.events[i]?.id} data-layer={node.layer}
            d={'M'+x+' 0v'+height} stroke="currentColor" opacity={active===i ? .5 : .12} strokeDasharray="3 4"/>)}
          {links.map(({line,x,y,angle},i)=><g key={atlas.events[i]?.id} className="read-wire"
            data-layer={points[i]?.node.layer} data-past={active>i} data-on={active===i}>
            <path d={line} stroke="currentColor" strokeWidth={active===i?2.5:1.8}/>
            <path d="M-3 -4.5 4 0-3 4.5Z" fill="currentColor" transform={'translate('+x+' '+y+') rotate('+angle+')'}/>
            {state.playing&&active===i&&<circle key={state.timerKey} r="4" fill="currentColor" stroke="var(--bench)" strokeWidth="1.4">
              <animateMotion dur={2.15/state.speed+'s'} path={line} fill="freeze"/>
            </circle>}
          </g>)}
        </svg>
        <ol aria-label="Interactive path by layer">
          {points.map(({node,x,y},i)=>{
            const event=atlas.events[i];
            if(!event)return null;
            const label='Path step '+(i+1)+' · '+layerLabels[node.layer][0]+' · '+node.title+' · '+event.title;
            return <li key={event.id} data-layer={node.layer} style={{left:x,top:y}}>
              <button type="button" aria-label={label} title={label} aria-pressed={i===active} tabIndex={i===active?0:-1}
                onClick={()=>choose(i)} onKeyDown={e=>{
                  if(e.altKey||e.metaKey||e.ctrlKey)return;
                  const index=e.key==='Home'?0:e.key==='End'?points.length-1:e.key==='ArrowLeft'||e.key==='ArrowUp'?i-1:
                    e.key==='ArrowRight'||e.key==='ArrowDown'?i+1:undefined;
                  if(index===undefined)return;
                  e.preventDefault();
                  const next=viewport.current?.querySelectorAll('button')[index];
                  if(next){
                    choose(index);
                    next.focus({preventScroll:true});
                  }
                }}>
                <span>{i+1}</span>
              </button>
            </li>;
          })}
        </ol>
      </div>
    </div>
  </div>;
}

export function ReadingDiagram(){
  const [conditions,show]=useState(false);
  const {atlas,active,state,dispatch}=useBench();
  const event=atlas.events[active];
  if(!event)return null;
  const node=atlas.node(event.componentId);
  const edge=event.relationshipId?atlas.edge(event.relationshipId):null;
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const label=state.playing?'Pause':edge?'Play':'Replay';
  function inspect(id:string,sources=false){
    dispatch({type:'select',id,sources});
    focusAfterOpen('context');
  }
  return <section className="read-diagram" id="reading-diagram" data-reading-place="diagram"
    tabIndex={-1} aria-labelledby="reading-diagram-title" data-layer={node.layer}>
    <div className="read-transport">
      <h3 id="reading-diagram-title">
        <Icon name="route" size={18}/>Interactive path
      </h3>
      <strong>{active+1} / {atlas.events.length}</strong>
      <div>
        <button type="button" aria-disabled={active===0} aria-label="Previous path step"
          onClick={()=>dispatch({type:'step',index:active-1})}><Icon name="back" size={16}/></button>
        <button type="button" className="primary" aria-label={label+' path'} aria-disabled={manual}
          onClick={()=>dispatch({type:state.playing?'pause':'play'})}>
          <Icon name={state.playing?'pause':'play'} size={15}/>{label}
        </button>
        <button type="button" aria-disabled={!edge} aria-label="Next path step"
          onClick={()=>dispatch({type:'step',index:active+1})}><Icon name="next" size={16}/></button>
        <button type="button" title="Reset path" aria-label="Reset path" onClick={()=>dispatch({type:'step',index:0})}>
          <Icon name="reset" size={15}/>
        </button>
        <select aria-label="Path playback speed" value={state.speed} onChange={e=>dispatch({type:'speed',speed:Number(e.target.value)})}>
          {[.5,1,2].map(speed=><option key={speed} value={speed}>{speed}×</option>)}
        </select>
      </div>
    </div>
    <PathPlot/>
    <div className="read-caption">
      <button type="button" className="text-link" aria-label={'Open path component · '+node.title}
        onClick={()=>inspect(node.id)}><Icon name={symbols[node.componentType]} size={17}/>{node.title}</button>
      {edge&&<button type="button" className="text-link read-via" onClick={()=>inspect(edge.id)}
        aria-label={'Open path connection · '+edge.label}>
        {edge.relationshipType.replaceAll('-',' ')}<Icon name="next" size={15}/>{atlas.node(edge.toId).shortTitle}
      </button>}
      <b>{event.title}</b>
      <p>{event.summary}</p>
      <small className="trust-caption">{event.epistemicLabel} · {edge?.condition??'End of path'}</small>
      <small>{manual?'Step manually with the arrows or numbers. ':''}Numbers show order in this example. Spacing does not measure elapsed time.</small>
      <div className="actions">
        <button type="button" className="text-link" onClick={()=>{dispatch({type:'pause'});jump('step-'+active);}}>
          <Icon name="book" size={15}/>Read step {active+1}
        </button>
        <button type="button" className="text-link" onClick={()=>inspect(event.id,true)}>
          <Icon name="source" size={15}/>Path evidence
        </button>
        <button type="button" className="text-link" aria-haspopup="dialog" onClick={dialogOpener(()=>{dispatch({type:'pause'});show(true);})}>
          Path conditions
        </button>
      </div>
    </div>
    {conditions&&<Conditions close={()=>show(false)}/>}
  </section>;
}
