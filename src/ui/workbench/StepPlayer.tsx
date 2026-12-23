import { Fragment, type KeyboardEvent, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {stepThrough, type SessionSteps} from '../../application/step-through.ts';
import type {Range} from '../../domain/simulation/recognizer.ts';
import {GuidedListing} from './CodeGuide';
import {layerLabels,symbols} from './labels';
import {Icon} from './Icon';
import { Outcome } from './Outcome';
import {useBench} from './session';
import { focusAfterOpen, focusNextFrame } from './focus';
import {BreakableName} from './BreakableName';
import '../styles/step-player.css';

type Props={close():void;locate(range:Range):void};
const captions={input:'Input',argument:'Parameter',call:'Call',model:'Values',result:'Result'};

// Keep both step strips centered after resize, font changes or a new selection.
// Only scroll the strip so reading a longer explanation never shifts the dialog.
function useStepStrip(index:number){
  const strip=useRef<HTMLDivElement>(null);
  useLayoutEffect(()=>{
    const rail=strip.current;
    const selected=rail?.querySelectorAll('button')[index];
    if(!rail||!selected)return;
    const reveal=()=>{
      rail.scrollLeft+=selected.getBoundingClientRect().left-rail.getBoundingClientRect().left
        -(rail.clientWidth-selected.clientWidth)/2;
    };
    reveal();
    const observer=new ResizeObserver(reveal);
    observer.observe(rail);
    observer.observe(selected);
    return ()=>observer.disconnect();
  },[index]);
  return strip;
}

function stepKey(event:KeyboardEvent<HTMLButtonElement>,i:number,last:number,move:(next:number)=>void){
  const next=event.key==='ArrowRight'?i+1:event.key==='ArrowLeft'?i-1:event.key==='Home'?0:event.key==='End'?last:-1;
  if(next<0||next>last)return;
  event.preventDefault();
  move(next);
  event.currentTarget.parentElement?.querySelectorAll('button')[next]?.focus({preventScroll:true});
}

type CallMapProps={
  call:number;result:number;index:number;playing:boolean;
  move(next:number):void;trace(at:number):void;inspect(id:string):void;
};

function CallMap({call,result,index,playing,move,trace,inspect}:CallMapProps){
  const {atlas}=useBench();
  const rail=useStepStrip(index);
  const region=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    region.current?.scrollIntoView({block:'nearest'});
  },[]);
  const current=atlas.events[index];
  if(!current)return null;
  const node=atlas.node(current.componentId);
  const role=(at:number)=>at===call&&at===result?'Call & result':at===call?'Call':at===result?'Result focus':'';
  const stop=role(index);
  return <section className="step-map" aria-label="Call on the reference path" ref={region}>
    <div className="step-map-head">
      <h3>Reference path</h3>
      <small>Call at {call+1}{result>=0?' · Result focus at '+(result+1):''} · Numbers follow the lesson diagram.</small>
    </div>
    <div className="step-places" ref={rail}>
      {atlas.events.map(({id,componentId},at)=>{
        const item=atlas.node(componentId);
        const label=role(at);
        return <Fragment key={id}><button type="button" data-layer={item.layer}
          aria-current={index===at?'step':undefined}
          aria-label={'Reference stop '+(at+1)+' · '+item.shortTitle+(label?' · '+label:'')}
          onKeyDown={e=>stepKey(e,at,atlas.events.length-1,move)} onClick={()=>move(at)}>
          <span><Icon name={symbols[item.componentType]} size={16}/>{at+1}</span>
          <b><BreakableName name={item.shortTitle}/></b>
          {label&&<small>{label}</small>}
        </button>
        {at<atlas.events.length-1&&<span aria-hidden="true" data-layer={item.layer}><Icon name="arrow" size={16}/></span>}
        </Fragment>;
      })}
    </div>
    <div className="step-place" data-layer={node.layer}>
      <div>
        <small>{index+1} of {atlas.events.length} · {layerLabels[node.layer][0]}{stop?' · '+stop:''}</small>
        <h4><BreakableName name={node.shortTitle}/> · {current.title}</h4>
        <p>{current.summary}</p>
      </div>
      <div className="actions">
        <button type="button" className="text-link" onClick={()=>inspect(current.id)}>
          <Icon name="book" size={15}/>Stop evidence
        </button>
        <button type="button" onClick={()=>trace(index)}><Icon name="trace" size={15}/>Open stop {index+1} in trace</button>
      </div>
    </div>
    <span className="sr" aria-live="polite">{!playing&&'Reference stop '+(index+1)+' · '+node.shortTitle+' · '+current.title+' · '+current.summary}</span>
  </section>;
}

function Player({steps,close,locate}:Props&{steps:SessionSteps}){
  const {atlas,env,state,dispatch}=useBench();
  const {run,frames,values,callAt}=steps;
  const {reading}=run;
  const [index,seek]=useState(0);
  const [stop,stopAt]=useState<number|null>(null);
  const [playing,play]=useState(false);
  const [speed,rate]=useState(state.speed);
  const last=frames.length-1;
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const end=index===last;
  const active=frames[index];
  const here=useStepStrip(index);
  const [pathOpen,showPath]=useState(false);
  const [place,choose]=useState<number|null>(null);
  const result=atlas.events.findIndex(e=>e.componentId===run.focus);
  const reference=place??(end&&result>=0?result:reading.anchor);
  const paused=stop===index && !playing;
  useEffect(()=>{
    if(!playing)return;
    if(end||manual){play(false);return;}
    return env.later(()=>{
      if(stop===index+1 || last===index+1)play(false);
      choose(null);
      seek(index+1);
    },3100/speed);
  },[playing,end,manual,index,stop,last,env,speed]);
  useEffect(()=>{
    function hidden(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[]);
  if(!active)return null;
  const {field,title,kind,detail,argument=-1,value,role}=active;
  const inspected=atlas.node(run.focus);
  const anchor=atlas.node(atlas.labAnchor);
  const filtered={...reading,fragment:{...reading.fragment,marks:reading.fragment.marks.filter(mark=>
    mark.start===field.range.start && mark.end===field.range.end)}};
  const onInput=kind==='input';
  function move(next:number) {
    if(next<0||next>last)return;
    choose(null);seek(next);play(false);
  }
  function toggle(){
    if(manual)return;
    choose(null);
    if(end)seek(0);
    play(!playing);
  }
  function inspect(id:string,sources=false){
    close();
    dispatch({type:'select',id,sources});
    focusAfterOpen('context');
  }
  function trace(index:number){
    close();
    dispatch({type:'step',index,reveal:true});
    focusNextFrame(()=>document.querySelector<HTMLElement>('#workpad [data-action=trace]')?.focus());
  }
  function apply(){
    close();dispatch({type:'simulate',validateOnly:false});
    focusNextFrame(()=>{
      const result=document.querySelector<HTMLElement>('#workpad .result');
      result?.focus({preventScroll:true});
      result?.scrollIntoView({block:'nearest'});
    });
  }
  return <div className="guide step-player" data-playing={playing}>
    <div className="guide-head">
      <h3>{atlas.chapter?.lab.helper?'Teaching helper · ':''}<BreakableName name={atlas.call}/></h3>
      <span><Icon name="lab" size={16}/>Simulation only · No code runs</span>
    </div>
    <div className="step-controls">
      <button type="button" aria-label="Previous code step" aria-disabled={!index} onClick={()=>move(index-1)}><Icon name="back"/></button>
      <button type="button" className="primary" aria-label={playing?'Pause code steps':end?'Replay code steps':'Play code steps'}
        aria-disabled={manual} onClick={toggle}><Icon name={playing?'pause':end?'reset':'play'} size={15}/>
        <span>{playing?'Pause':end?'Replay':'Play'}</span></button>
      <button type="button" aria-label="Next code step" aria-disabled={end} onClick={()=>move(index+1)}><Icon name="step"/><span>Next</span></button>
      <select aria-label="Code step speed" value={speed} disabled={manual}
        onChange={e=>rate(Number(e.target.value) as typeof speed)}>
        {[0.5,1,2].map(v=><option key={v} value={v}>{v}×</option>)}
      </select>
      <button type="button" aria-label="Pause here during playback" aria-pressed={stop===index} disabled={manual}
        title="Pause here during playback" onClick={()=>{play(false);stopAt(stop===index?null:index);}}>
        <Icon name="bookmark" size={16}/><span>{stop===index?'Clear stop':'Pause here'}</span>
      </button>
      <strong>{index+1} / {frames.length}</strong>
    </div>
    <div className="step-content">
    <div className="step-rail" ref={here}>
      {frames.map((step,i)=><button type="button" key={step.kind+'-'+step.field.range.start}
        aria-current={i===index?'step':undefined} data-kind={step.kind} data-stop={stop===i}
        aria-label={'Code step '+(i+1)+' · '+step.title+(stop===i?' · pause here':'')} onClick={()=>move(i)}
        onKeyDown={e=>stepKey(e,i,last,move)}>
        <span>{i+1}{stop===i?' •':''}</span>{step.kind==='argument'?'Arg '+((step.argument??0)+1):captions[step.kind]}
      </button>)}
    </div>
    <small>{manual?'Manual mode · Choose Next or a numbered step.':paused?'Stopped here. Play to continue.':
      stop!==null?'Playback pauses at step '+(stop+1)+'.':'Review parameters in signature order. Set a stop to pause on a step.'}</small>
    <div className="guide-columns">
      <div className="step-code">
        <GuidedListing reading={filtered} field={field} argument={argument} cue={undefined}/>
        <div className="actions">
          <button type="button" className="text-link" onClick={()=>{close();locate(field.range);}}>
            <Icon name="code" size={15}/>Edit line {field.range.line}
          </button>
          <button type="button" className="text-link" onClick={()=>trace(reading.anchor)}><Icon name="trace" size={15}/>Open trace at call</button>
          <button type="button" className="text-link" aria-expanded={pathOpen}
            onClick={()=>{play(false);choose(null);showPath(!pathOpen);}}>
            <Icon name="route" size={15}/>{pathOpen?'Hide path':'Map the call'}
          </button>
        </div>
      </div>
      <section className="step-notes" aria-label="Current simulation step">
        <div className="step-annotation" key={index} data-kind={kind}>
          <small>{index+1} of {frames.length} · {role??captions[kind]}</small>
          <h3><BreakableName name={title}/></h3>
          {end && <Outcome status={run.status}/>}
          {value!==undefined&&<code>{kind==='call'?'Return type · ':''}{value}</code>}
          <p>{detail}</p>
          {kind==='model'&&<dl>{values.map(({name,value})=>
            <div key={name+'-'+value}><dt>{name}</dt><dd>{value}</dd></div>)}</dl>}
          {kind==='call'&&<p>{reading.signature?.guide.result}</p>}
        </div>
        {end?<button type="button" className="primary" onClick={apply}>
          Show in output <Icon name="next" size={15}/></button>:
        <button type="button" className="text-link" onClick={()=>move(index<callAt?callAt:last)}>
          {index<callAt?'Skip to call':'Skip to result'}<Icon name="next" size={15}/></button>}
        <button type="button" className="text-link" onClick={()=>inspect(end?inspected.id:anchor.id)}>
          <Icon name="inspector" size={16}/>Inspect <BreakableName name={end?inspected.shortTitle:anchor.shortTitle}/>
        </button>
      </section>
    </div>
    {pathOpen&&<CallMap call={reading.anchor} result={result} index={reference} playing={playing}
      move={next=>{play(false);choose(next);}} trace={trace} inspect={id=>inspect(id,true)}/>}
    <div className="step-footer">
      <small>{onInput?'The marked value is editable. ':''}Steps explain the example. They do not predict instruction timing.</small>
      <button type="button" className="text-link" onClick={()=>inspect(reading.fragment.example.id,true)}>
        <Icon name="book" size={16}/>Example evidence</button>
    </div>
    </div>
    <span className="sr" aria-live="polite">{!playing&&'Step '+(index+1)+' · '+title+' · '+(value??detail)}</span>
  </div>;
}

export default function StepPlayer(props:Props){
  const {atlas,state,current,dispatch}=useBench();
  const example=atlas.example(current.exampleId);
  const steps=useMemo(()=>stepThrough(atlas,example,state.draft),[atlas,example,state.draft]);
  if(!steps)return <>
    <p role="alert">This draft has an unsupported edit. Validate it to find the first issue before stepping through the example.</p>
    <button type="button" className="primary" onClick={()=>{
      props.close();dispatch({type:'simulate',validateOnly:true});
      focusNextFrame(()=>document.querySelector<HTMLElement>('#workpad .result')?.focus());
    }}>Validate draft</button>
  </>;
  return <Player {...props} steps={steps}/>;
}
