import { useEffect, useEffectEvent, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { atlasFor } from '../../domain/atlas.ts';
import type { Hop } from '../../domain/connections.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import { Icon } from './Icon';
import { Participant } from './Machine';
import { useBench } from './session';
import '../styles/route-player.css';

type Props={
  children?:ReactNode; hops:Hop[]; index:number; select(i:number):void; leave():void; backLabel?:string;
  open(topic:string,id:string,where:'map'|'evidence'|'inspect',at:number):void;
};
export function RoutePlayer({children,hops,index,select,leave,open,backLabel='Route list'}:Props) {
  const {state,atlas,env}=useBench();
  const advance=useEffectEvent((i:number)=>select(i));
  const [playing,play]=useState(false);
  const [finished,finish]=useState(false);
  const [speed,pace]=useState(state.speed);
  const [tick,restart]=useState(0);
  const list=useRef<HTMLOListElement>(null);
  const back=useRef<HTMLButtonElement>(null);
  const item=hops[index];
  const last=index+1===hops.length;
  const manual=state.discrete||state.reduced||!!state.study.preferences?.reduceMotion;
  const running=playing&&!manual;
  const duration=3400/speed;
  useEffect(()=>{
    const dialog=back.current?.closest('dialog');
    if(dialog)dialog.scrollTop=0;
    back.current?.focus({preventScroll:true});
  },[]);
  useEffect(()=>{
    if(manual)play(false);
    if(!running)return;
    function hidden(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hidden);
    const cancel=env.later(()=>{
      if(last){play(false);finish(true);}
      else advance(index+1);
    },duration);
    return ()=>{cancel();document.removeEventListener('visibilitychange',hidden);};
  },[index,last,duration,running,manual,env]);
  useEffect(()=>{
    const rail=list.current;
    const row=rail?.children[index];
    if(!rail?.clientHeight||!row)return;
    const top=row.getBoundingClientRect().top-rail.getBoundingClientRect().top;
    if(top<0||top+row.clientHeight>rail.clientHeight)rail.scrollTop+=top;
  },[index]);
  function seek(at:number){
    if(at<0||at>=hops.length)return;
    play(false);
    finish(false);
    select(at);
  }
  if(!item)return <button type="button" onClick={leave}>Back to connections</button>;
  const {edge,origin,destination,reverse,topicId}=item;
  const path=atlasFor(atlas,topicId);
  const note=connectionNote(path.chapter,edge)
    ||path.events.find(e=>e.relationshipId===edge.id)?.summary
    ||path.claimsFor(edge)[0]?.statement;
  const inspect=(id:string)=>open(topicId,id,'inspect',index);
  const direction=reverse?'Read in reverse':'Forward';
  return <div className="route-player">
    <div className="bar route-summary">
      <button ref={back} type="button" className="text-link" onClick={leave}><Icon name="back" size={16}/>{backLabel}</button>
      <span>Study route · Published arrows stay fixed · No code runs</span>
    </div>
    <div className="walk-body">
      <nav className="walk-stages" aria-label="Connection steps">
        <div className="bar"><b>Links</b><small>{index+1} of {hops.length}</small></div>
        <ol ref={list}>{hops.map((hop,i)=><li key={hop.edge.id} data-layer={hop.destination.layer}>
          <button type="button" aria-current={index===i?'step':undefined} onClick={()=>seek(i)}
            aria-label={'Link '+(i+1)+' · '+hop.origin.title+' to '+hop.destination.title+(hop.reverse?' · reversed':'')}
            onKeyDown={e=>{
              const key=e.key;
              if(!['ArrowUp','ArrowDown','Home','End'].includes(key))return;
              e.preventDefault();
              const n=key==='Home'?0:key==='End'?hops.length-1:i+(key==='ArrowDown'?1:-1);
              list.current?.querySelectorAll('button')[n]?.focus();
            }}>
            <span>{i+1}</span>
            <div>{hop.destination.shortTitle}<small>{atlas.directory.slices.get(hop.topicId)?.label}{hop.reverse?' · reverse':''}</small></div>
          </button>
        </li>)}</ol>
        <select aria-label="Jump to link" value={index} onChange={e=>seek(Number(e.target.value))}>
          {hops.map((hop,i)=><option key={hop.edge.id} value={i}>
            {i+1}/{hops.length} · {hop.origin.shortTitle} {hop.reverse?'←':'→'} {hop.destination.shortTitle}
          </option>)}
        </select>
      </nav>
      <div className="walk-player" data-layer={origin.layer} data-playing={running} data-backward={reverse}
        style={{'--transfer-time':duration+'ms'} as CSSProperties}>
        <div className="walk-stage">
          <Participant node={origin} open={inspect}/>
          <button type="button" className="bridge" title={edge.label}
            aria-label={'Inspect relationship · '+edge.label} onClick={()=>inspect(edge.id)}>
            <span>{edge.relationshipType.replaceAll('-',' ')}</span>
            <span className="track" aria-hidden="true">
              <i/><Icon name="arrow" size={22}/>
              {running&&<i className="pulse" key={edge.id+tick+':'+speed}/>}
            </span>
          </button>
          <Participant node={destination} open={inspect}/>
        </div>
        <div className="walk-caption">
          <div className="walk-conditions">
            <span><Icon name={reverse?'back':'next'} size={16}/>{direction}</span>
            <span>{path.label} · {edge.condition}</span>
          </div>
          <h3>{edge.label}</h3>
          <div className="edge-direction" data-published={edge.id}>
            {path.node(edge.fromId).shortTitle} → {path.node(edge.toId).shortTitle}
          </div>
          {note&&<p>{note}</p>}
          <div className="actions">
            <button type="button" className="text-link" onClick={()=>open(topicId,edge.id,'evidence',index)}>
              <Icon name="book" size={16}/>Link sources ({edge.sourceIds.length})</button>
            <button type="button" className="text-link" onClick={()=>open(topicId,edge.id,'map',index)}>
              <Icon name="layers" size={16}/>Open on map</button>
          </div>
        </div>
      </div>
    </div>
    <div className="bar player-controls">
      <div className="actions">
        <button type="button" className="primary" disabled={manual} onClick={()=>{
          if(finished){select(0);finish(false);}
          restart(tick+1);
          play(!running);
        }}><Icon name={running?'pause':'play'} size={15}/>{running?'Pause':finished?'Replay':'Play route'}</button>
        <button type="button" title="Previous link" aria-label="Previous link" aria-disabled={!index} onClick={()=>seek(index-1)}>
          <Icon name="back" size={15}/><span>Previous</span></button>
        <button type="button" title="Next link" aria-label="Next link" aria-disabled={last} onClick={()=>seek(index+1)}>
          <span>Next</span><Icon name="next" size={15}/></button>
        <button type="button" title="Reset route" aria-label="Reset route" onClick={()=>seek(0)}>
          <Icon name="reset" size={15}/><span>Reset</span></button>
        <select aria-label="Route speed" disabled={manual} value={speed} onChange={e=>pace(Number(e.target.value))}>
          {[0.5,1,2].map(s=><option key={s} value={s}>{s}×</option>)}
        </select>
      </div>
      <strong>{index+1} / {hops.length}</strong>
    </div>
    <small className="route-help">{manual?'Manual mode. Choose a link or use the step controls. ':
      'The pulse follows each published arrow. '}A reverse step reads from the arrowhead toward the tail.</small>
    {children&&<div onFocusCapture={()=>play(false)} onPointerDownCapture={()=>play(false)}>{children}</div>}
    <span className="sr" role="status">Link {index+1} of {hops.length}. {origin.title} to {destination.title}.
      {' '}{direction}. {edge.label}. {note} {finished?'Route complete.':''}</span>
  </div>;
}
