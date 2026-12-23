import {ActivityLink} from './ActivityLink';
import { focusNextFrame } from './focus';
import { lazy, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ConditionDetails } from './Conditions';
import { Dialog, Enhancement } from './Controls';
import { Icon } from './Icon';
import { layerLabels } from './labels';
import { useBench } from './session';
import { Playback, SimulationLink } from './Trace';
import { Machine, Participant } from './Machine';
import { SequenceChart } from './SequenceChart';

const TraceDrill=lazy(()=>import('./TraceDrill'));
function Stages() {
  const { atlas, active, dispatch } = useBench();
  const list = useRef<HTMLOListElement>(null);
  useEffect(()=>{
    const el=list.current;
    const here=el?.children[active];
    if (!el || !here || !el.clientHeight) return;
    const offset=here.getBoundingClientRect().top-el.getBoundingClientRect().top;
    if (offset < 0 || offset + here.clientHeight > el.clientHeight) el.scrollTop += offset - el.clientHeight/2 + here.clientHeight/2;
  },[active]);
  return <nav className="walk-stages" aria-label="Walkthrough steps">
    <div className="bar"><b>Steps</b><small>{active+1} of {atlas.events.length}</small></div>
    <ol ref={list}>
      {atlas.events.map((step,i)=>{
        const node = atlas.node(step.componentId);
        return <li key={step.id} data-layer={node.layer}>
          <button type="button" aria-label={`Step ${i+1} · ${node.shortTitle} · ${step.title}`}
            data-done={i<active} aria-current={i===active?'step':undefined}
            onClick={()=>dispatch({type:'step',index:i})} onKeyDown={e=>{
              const keys:Record<string,number>={ArrowDown:i+1,ArrowUp:i-1,Home:0,End:atlas.events.length-1};
              if(!Object.hasOwn(keys,e.key))return;
              e.preventDefault();
              const next=keys[e.key];
              if(next!==undefined) list.current?.querySelectorAll('button')[next]?.focus();
            }}>
            <span>{i<active?<Icon name="check" size={15}/>:i+1}</span>{node.shortTitle}
          </button>
        </li>;
      })}
    </ol>
    <select aria-label="Go to step" value={active} onChange={e=>dispatch({type:'step',index:Number(e.target.value)})}>
      {atlas.events.map((step,i)=><option key={step.id} value={i}>{i+1} / {atlas.events.length} · {atlas.node(step.componentId).shortTitle}</option>)}
    </select>
  </nav>;
}

export function Walkthrough({close,practice,initialSequence=false}:{close():void;practice:boolean;initialSequence?:boolean}){
  const [exercise,showExercise]=useState(practice);
  const exerciser=useRef<HTMLButtonElement>(null);
  const {atlas,state,current,active,dispatch}=useBench();
  const [conditions,show]=useState(false);
  const [sequence,showSequence]=useState(initialSequence);
  const opener=useRef<HTMLButtonElement>(null);
  const event=atlas.event(current.traceId);
  const link=event.relationshipId?atlas.edge(event.relationshipId):null;
  const from=atlas.node(event.componentId);
  const to=link && atlas.node(link.toId);
  const manual=state.reduced || state.discrete || !!state.study.preferences?.reduceMotion;
  function open(id:string,sources=false) {
    close();
    dispatch({type:'select',id,sources});
    focusNextFrame(()=>document.getElementById('dossier-title')?.focus());
  }
  function lesson() {
    close();
    dispatch({type:'navigate',route:'learn'});
    focusNextFrame(()=>document.getElementById('workbench-content')?.focus());
  }
  function toggleConditions(open:boolean) {
    dispatch({type:'pause'});
    show(open);
    focusNextFrame(()=>{
      const target=open?document.querySelector<HTMLButtonElement>('dialog[open] .back-to-walk'):opener.current;
      target?.focus({preventScroll:true});
      if(open){
        const dialog=target?.closest('dialog');
        if(dialog)dialog.scrollTop=0;
      }else target?.scrollIntoView({block:'nearest'});
    });
  }
  function watch(index:number){
    showExercise(false);
    dispatch({type:'step',index,reveal:true});
    focusNextFrame(()=>{
      exerciser.current?.focus({preventScroll:true});
      const modal=exerciser.current?.closest('dialog');
      if(modal)modal.scrollTop=0;
    });
  }
  if(exercise)return <Dialog title="Rebuild the trace" close={close}>
    <Enhancement loading={<p role="status">Loading trace practice…</p>}
      fallback={<button type="button" onClick={()=>watch(active)}>Practice unavailable · Back to timeline</button>}>
      <TraceDrill watch={watch} lesson={lesson}/>
    </Enhancement>
  </Dialog>;
  return <Dialog title={conditions?'Modeled conditions':'Animation timeline'} close={conditions?()=>toggleConditions(false):close}>
    {conditions?<ConditionDetails close={()=>toggleConditions(false)} leave={close} returnToWalk/>:
    <div className="walkthrough">
      <ActivityLink to={{type:'timeline',event:event.id,style:sequence?'sequence':'handoff'}} pause={()=>dispatch({type:'pause'})}/>
      <div className="walk-title">
        <b><Icon name="trace"/>Reference · {atlas.workflow.title}</b>
        <fieldset className="seq-format" aria-label="Diagram style">
          <button type="button" onClick={()=>showSequence(false)} aria-pressed={!sequence}><Icon name="cube" size={16}/>Handoff</button>
          <button type="button" onClick={()=>showSequence(true)} aria-pressed={sequence}><Icon name="sequence" size={16}/>Sequence</button>
        </fieldset>
        <button type="button" ref={exerciser} className="rebuild-start" onClick={()=>{
          dispatch({type:'pause'});showExercise(true);
        }}><Icon name={state.study.traceGoals?.[atlas.workflow.id]?'check':'route'} size={16}/>Rebuild trace</button>
        <small>Simulation only · No code runs</small>
      </div>
      <div className="walk-body" data-chart={sequence}>
        {!sequence && <Stages/>}
        <div className="walk-player" data-layer={from.layer} data-playing={state.playing && !manual}
          style={{'--transfer-time':`${2300/state.speed}ms`} as CSSProperties}>
          {sequence ? <SequenceChart open={open}/> : <div className="walk-stage">
            <Participant node={from} open={open}/>
            {link && to ? <>
              <button type="button" className="bridge" title={link.label}
                aria-label={'Inspect connection · '+link.label} onClick={()=>open(link.id)}>
                <span>{link.relationshipType.replaceAll('-',' ')}</span>
                <span className="track" aria-hidden="true">
                  <i/><Icon name="arrow" size={22}/>
                  {state.playing && !manual && <i className="pulse" key={state.timerKey}/>}
                </span>
              </button>
              <Participant node={to} open={open}/>
            </> : <>
              <div className="bridge"><span>End</span><span className="track"><i/><Icon name="arrow" size={22}/></span></div>
              <div className="participant" data-layer="user-mode">
                <Machine glyph="check" type="result"/><span>Complete</span><small>End of path</small>
              </div>
            </>}
          </div>}
          <div className="walk-caption">
            <div className="walk-conditions">
              <span><Icon name={layerLabels[from.layer][1]} size={16}/>{event.epistemicLabel}</span>
              <span>{link?.condition??'Trace complete'}</span>
              <button ref={opener} type="button" className="text-link" onClick={()=>toggleConditions(true)}>
                <Icon name="route" size={15}/>Conditions</button>
            </div>
            <h3>{event.title}</h3>
            <p>{event.summary}</p>
            <div className="actions">
              <button className="text-link" type="button" onClick={()=>open(event.id,true)}>
                <Icon name="book" size={16}/>Step evidence ({event.sourceIds.length})
              </button>
              {sequence && <span className="seq-count">{active+1} of {atlas.events.length}</span>}
              {link ? !sequence && <button type="button" className="text-link" onClick={()=>open(from.id)}>
                <Icon name="inspector" size={16}/>Inspect {from.shortTitle}
              </button> : <button type="button" className="text-link" onClick={lesson}>
                <Icon name="check" size={16}/>Knowledge check
              </button>}
            </div>
          </div>
        </div>
      </div>
      <Playback/>
      <SimulationLink close={close}/>
      {manual && <p className="manual-help">Manual mode · Choose Next, Previous or a step. {state.discrete?'Text trace is on.':'Reduced motion is on.'}</p>}
      <span className="sr" aria-live="polite">{state.announcement}</span>
    </div>}
  </Dialog>;
}
