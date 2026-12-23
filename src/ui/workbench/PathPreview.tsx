import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {previewPath,type PathPlan} from '../../domain/path-preview.ts';
import { focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { Participant } from './Machine';
import { useBench } from './session';
import '../styles/path-preview.css';

type Props={plan:PathPlan;back():void;close():void;open(id:string):void};
export default function PathPreview({plan,back,close,open}:Props){
  const {state,atlas,dispatch,env}=useBench();
  const steps=useMemo(()=>previewPath(atlas,plan),[atlas,plan]);
  const [index,go]=useState(0);
  const [choice,pick]=useState<string>();
  const [playing,play]=useState(false);
  const [finished,finish]=useState(false);
  const [speed,pace]=useState(1);
  const first=useRef<HTMLButtonElement>(null);
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const running=playing&&!manual;
  const duration=9400/speed;
  const stop=steps[index],next=steps[index+1];
  const current=stop?.links.find(c=>c.edge.id===choice)??stop?.take;
  function move(i:number){
    if(i<0||i>=steps.length)return;
    play(false);finish(false);go(i);pick(undefined);
  }
  useEffect(()=>{
    const dialog=first.current?.closest('dialog');
    if(dialog)dialog.scrollTop=0;
    first.current?.focus({preventScroll:true});
    function hidden(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[]);
  useEffect(()=>{
    const dialog=first.current?.closest('dialog');
    function dismiss(event:Event){
      event.preventDefault();
      event.stopImmediatePropagation();
      back();
    }
    dialog?.addEventListener('cancel',dismiss,{capture:true});
    return ()=>dialog?.removeEventListener('cancel',dismiss,{capture:true});
  },[back]);
  useEffect(()=>{
    if(!running||document.hidden){if(playing)play(false);return;}
    return env.later(()=>{
      if(index+1===steps.length){finish(true);play(false);return;}
      go(index+1);pick(undefined);
    },duration);
  },[duration,env,index,playing,running,steps.length]);
  if(!stop||!current)return <button type="button" onClick={back}>Return to paths</button>;
  const {member,lesson,call,transition,article,anchor}=stop;
  const {edge,start,end,event}=current;
  function inspect(id:string,sources=false){
    close();
    dispatch({type:'topic',id:member.id,selectedId:id,tab:sources?'Sources':'Overview'});
    focusAfterOpen('context');
  }
  function launch(where:'article'|'simulation'|'architecture'){
    close();
    dispatch({type:'topic',id:member.id,route:where==='article'?'article':'explore',
      pane:where==='simulation'?'simulation':'architecture',selectedId:where==='simulation'?anchor:start.id});
    focusAfterOpen(where==='article'?'article':where==='simulation'?'editor':'map');
  }
  const label='Topic '+(index+1)+' of '+steps.length;
  return <div className="path-preview">
    <div className="path-ident">
      <button type="button" className="text-link" onClick={back} ref={first}><Icon name="back" size={16}/>All paths</button>
      <h3>{plan.title}</h3>
      <small>{plan.done} of {plan.total} checks</small>
    </div>
    <div className="preview-pacing">
      <div className="actions">
        <button type="button" className="primary" disabled={manual} onClick={()=>{
          if(finished)move(0);
          play(!running);
        }}><Icon name={running?'pause':'play'} size={15}/>{running?'Pause':finished?'Replay path':'Play path'}</button>
        <button type="button" aria-label="Previous topic" title="Previous topic" aria-disabled={index===0} onClick={()=>move(index-1)}>
          <Icon name="back" size={15}/>
        </button>
        <button type="button" aria-label="Next topic" title="Next topic" aria-disabled={!next} onClick={()=>move(index+1)}>
          <Icon name="next" size={15}/>
        </button>
        <select value={speed} aria-label="Path playback speed" disabled={manual} onChange={e=>pace(Number(e.target.value))}>
          {[0.5,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}
        </select>
      </div>
      <small>{manual?'Manual playback. Choose a topic or step forward.':'One example per topic. Arrows show relationships within a topic.'}</small>
    </div>
    <div className="preview-deck">
      <nav aria-label="Topics in this path">
        {steps.map(({member:item},i)=><button type="button" key={item.id} data-preview={item.id}
          onClick={()=>move(i)} aria-current={index===i?'step':undefined}>
          <b>{i+1}</b><span>{item.label}<small>{item.done===item.total?'Complete':item.done+' / '+item.total+' checks'}</small></span>
        </button>)}
        <select aria-label="Topic in this path" value={index} onChange={e=>move(Number(e.target.value))}>
          {steps.map(({member:item},i)=><option key={item.id} value={i}>{i+1} · {item.label}</option>)}
        </select>
      </nav>
      <div className="preview-slide">
        <div className="preview-question"><small>{label} · {member.label}</small><h3>{article?.question??member.title}</h3>
          {article&&<p>{article.answer}</p>}
        </div>
        <div className="walk-player" data-layer={start.layer} data-playing={running}
          style={{'--transfer-time':Math.round(duration/2)+'ms'} as CSSProperties}>
          <div className="walk-stage">
            <Participant node={start} open={inspect}/>
            <button type="button" className="bridge" aria-label={'Inspect relationship · '+edge.label} onClick={()=>inspect(edge.id)}>
              <span>{edge.relationshipType.replaceAll('-',' ')}</span>
              <span className="track" aria-hidden="true">
                <i/><Icon name="arrow" size={22}/>
                {running&&<i className="pulse" key={edge.id+':'+speed}/>}
              </span>
            </button>
            <Participant node={end} open={inspect}/>
          </div>
          <div className="preview-record">
            <label>Example relationship
              <select aria-label="Example relationship" value={edge.id} onChange={e=>{
                play(false);finish(false);pick(e.target.value);
              }}>
                {stop.links.map(link=><option key={link.edge.id} value={link.edge.id}>{link.start.shortTitle} → {link.end.shortTitle}</option>)}
              </select>
            </label>
            <div className="preview-statement"><b>{event.title}</b><p>{event.summary}</p></div>
            <div className="actions">
              <button type="button" className="text-link" onClick={()=>inspect(edge.id,true)}><Icon name="source" size={15}/>Sources ({edge.sourceIds.length})</button>
              <button type="button" className="text-link" onClick={()=>launch('architecture')}><Icon name="layers" size={15}/>Map</button>
              {article&&<button type="button" className="text-link" onClick={()=>launch('article')}><Icon name="book" size={15}/>Article</button>}
            </div>
          </div>
        </div>
      </div>
    </div>
    {transition&&next?<div className="preview-transition">
      <div><small>Why this topic comes next</small>{transition}</div>
      <button type="button" onClick={()=>move(index+1)}>{next.member.label}<Icon name="next" size={15}/></button>
    </div>:<div className="preview-transition"><div><small>End of path · Try it yourself</small>{article?.experiment??plan.summary}</div></div>}
    <div className="actions preview-launch">
      <button type="button" className="primary" onClick={()=>open(lesson.id)}><Icon name="book" size={16}/>
        {member.done===member.total?'Review lesson':member.done?'Resume lesson':'Start lesson'}</button>
      <button type="button" onClick={()=>launch('simulation')}><Icon name="code" size={16}/>Try {call}</button>
      <small>Only correct answers earn progress.</small>
    </div>
    <span className="sr" role="status">{label}. {member.label}. {article?.question} {start.title} to {end.title}. {event.summary} {transition}</span>
  </div>;
}
