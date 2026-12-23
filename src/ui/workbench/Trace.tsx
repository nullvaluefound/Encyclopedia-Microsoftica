import '../styles/run-landmarks.css';
import { runLandmarks } from '../../application/run-landmarks';
import { focusNextFrame } from './focus';
import { useEffect, useRef, useState } from 'react';
import { tabsLabel } from './labels';
import { Artifacts } from './Dossier';
import { Conditions } from './Conditions';
import { EvidenceButton } from './Controls';
import { Icon } from './Icon';
import { Lab, LabActions } from './Lab';
import { VisualLab } from './VisualLab';
import { CodePreview } from './CodePreview';
import { StepButton } from './StepButton';
import { useBench } from './session';

function Handoff() {
  const { atlas, current, state, dispatch } = useBench();
  const event = atlas.event(current.traceId);
  const link = event.relationshipId ? atlas.edge(event.relationshipId) : null;
  const from = atlas.node(event.componentId);
  const to = link && atlas.node(link.toId);
  return <fieldset className="handoff" aria-label="Current trace connection">
    <button type="button" data-layer={from.layer} onClick={() => dispatch({ type:'select', id:from.id })}>
      {from.shortTitle}
    </button>
    {link && to ? <>
      <button type="button" className="transfer" aria-label={`Inspect connection · ${link.label}`}
        title={link.label} onClick={() => dispatch({type:'select',id:link.id})}>
        <svg viewBox="0 0 60 20" height="20" aria-hidden="true">
          <path d="M1 10H57M50 4L57 10L50 16" fill="none" stroke="currentColor" strokeWidth="1.5"/>
          {state.playing && !state.reduced && !state.discrete && <circle key={`${event.id}-${state.speed}`} r="4" cy="10" fill="currentColor"
            style={{animationDuration:`${1.95/state.speed}s`}} />}
        </svg>
      </button>
      <button type="button" data-layer={to.layer} onClick={() => dispatch({type:'select',id:to.id})}>
        {to.shortTitle}
      </button>
    </> : <strong className="positive"><Icon name="check" size={16}/>Complete</strong>}
  </fieldset>;
}

export function Playback({walk}:{walk?:()=>void}) {
  const {atlas, active, state, dispatch}=useBench();
  const end=active===atlas.events.length-1;
  function move(index:number) {
    if(index>=0 && index<atlas.events.length)dispatch({type:'step',index});
  }
  return <div className={walk ? "bar controls" : "bar player-controls"}>
      <div className="actions">
        <button type="button" className="primary" aria-disabled={state.reduced || state.discrete || !!state.study.preferences?.reduceMotion}
          onClick={() => dispatch({ type: state.playing ? 'pause' : 'play' })}>
          <Icon name={state.playing ? 'pause' : 'play'} size={15} />
          {state.playing ? 'Pause' : end ? 'Replay' : active === 0 ? 'Start trace' : 'Play'}
        </button>
        <button type="button" aria-label="Previous" title="Previous step" aria-disabled={active === 0} onClick={() => move(active-1)}><Icon name="back" size={15} /><span>Previous</span></button>
        <button type="button" aria-label="Next" title="Next step" data-action={walk ? "next" : undefined} aria-disabled={end} onClick={() => move(active+1)}><span>Next</span><Icon name="next" size={15} /></button>
        <button type="button" aria-label="Reset" title="Reset trace" onClick={() => move(0)}><Icon name="reset" size={15} /><span>Reset</span></button>
        <select aria-label="Playback speed" value={state.speed} onChange={(e) => dispatch({ type: 'speed', speed: Number(e.target.value) })}>
          {[0.5,1,2].map((speed) => <option key={speed} value={speed}>{speed}×</option>)}
        </select>
        {walk && <button type="button" className="text-trace" aria-label="Text trace" title="Text trace" aria-pressed={state.discrete} onClick={() => {
          dispatch({ type: 'discrete' });
        }}><Icon name="list" size={16} /><span>Text trace</span></button>}
        {walk && <button type="button" className="open-walk" aria-label="Open walkthrough" title="Open walkthrough"
          onClick={event=>{event.currentTarget.focus({preventScroll:true});walk();}}>
          <Icon name="pc" size={18}/><span>Walkthrough</span>
        </button>}
      </div>
      <strong>{active+1} / {atlas.events.length}</strong>
    </div>;
}

export function SimulationLink({close}:{close?():void}){
  const {atlas,state,active,dispatch}=useBench();
  const run=runLandmarks(atlas,state.labResult,state.simulation);
  if(!run)return null;
  function output(){
    close?.();
    dispatch(atlas.chapter?{type:'model'}:{type:'pane',pane:'simulation'});
    focusNextFrame(()=>{
      const node=document.querySelector<HTMLElement>(atlas.chapter?'#workpad .model-readout':'#workpad .result');
      node?.focus({preventScroll:true});
      node?.scrollIntoView({block:'nearest'});
    });
  }
  function visit(index:number){
    dispatch({type:'step',index});
    if(close)return;
    focusNextFrame(()=>{
      const stop=document.querySelector<HTMLButtonElement>('#workpad .timeline [aria-current=step]');
      if(!stop?.getClientRects().length||document.querySelector('dialog[open]'))return;
      stop.focus({preventScroll:true});
      const workpad=stop.closest<HTMLElement>('#workpad');
      if(!workpad)return;
      if(getComputedStyle(workpad).overflowY==='visible'){
        stop.closest('.timeline')?.scrollIntoView({block:'start'});
      }else workpad.scrollTop=0;
    });
  }
  return <div className="run-landmarks">
    <button type="button" className="saved-result" onClick={output}>
      <Icon name="lab" size={16}/>
      <span>Your simulation · {run.inputs}<b>{run.status} · {run.output}</b>
        <span className="sr">Open simulation result</span></span>
      <Icon name="next" size={15}/>
    </button>
    <fieldset aria-label="Related stops on the reference trace">
      {run.markers.map(({index,role,name})=>
        <button type="button" key={index} aria-current={index===active?'step':undefined}
          onClick={()=>visit(index)}>
          <span>{index+1}</span><span>{role} · <b>{name}</b></span>
        </button>)}
    </fieldset>
  </div>;
}

export function Trace({expanded}:{expanded:boolean}) {
  const { atlas, active, state, current, dispatch } = useBench();
  const event = atlas.event(current.traceId);
  const link = event.relationshipId ? atlas.edge(event.relationshipId) : null;
  const [details, show] = useState(false);
  const ordered = state.discrete;
  const markers=runLandmarks(atlas,state.labResult,state.simulation)?.markers;
  const timeline = useRef<HTMLOListElement>(null);
  const end = active === atlas.events.length - 1;
  useEffect(() => {
    const strip = timeline.current;
    const step = strip?.children[active];
    if (!strip || !step) return;
    const reveal=()=>{
      const item = step.getBoundingClientRect();
      const viewport = strip.getBoundingClientRect();
      if (ordered) {
        if (item.top < viewport.top || item.bottom > viewport.bottom) {
          strip.scrollTop += item.top - viewport.top;
        }
        return;
      }
      if (strip.scrollWidth <= strip.clientWidth) return;
      if (item.left < viewport.left) strip.scrollLeft += item.left - viewport.left;
      if (item.right > viewport.right) strip.scrollLeft += item.right - viewport.right;
    };
    reveal();
    const observer=new ResizeObserver(reveal);
    observer.observe(step);
    observer.observe(strip);
    return ()=>observer.disconnect();
  }, [active,ordered]);
  function move(index: number) {
    if (index >= 0 && index < atlas.events.length) dispatch({ type: 'step', index });
  }
  return <div className="trace">
    {(state.reduced || state.discrete || !!state.study.preferences?.reduceMotion) && <p className="manual-help"><strong>Simulation only</strong> · Choose Previous, Next or an event to step manually.</p>}
    <div className="trace-group">
    <ol className={`timeline${ordered ? ' ordered' : ''}`} ref={timeline} aria-label="Reference trace">
      {atlas.events.map((item,index) => {
        const edge = item.relationshipId ? atlas.edge(item.relationshipId) : null;
        const marker=markers?.find(mark=>mark.index===index);
        const text = [index+1, item.title, marker?.role, ordered ? item.summary : '', item.epistemicLabel, edge?.condition, index < active ? 'Complete' : ''].filter(Boolean).join(' · ');
        return <li key={item.id} data-layer={atlas.node(item.componentId).layer}>
          <button type="button" data-event-id={item.id} data-condition={edge?.condition} data-trust={item.epistemicLabel}
            aria-current={index === active ? 'step' : undefined} data-complete={index < active}
            aria-label={text} title={text} onClick={() => move(index)} onKeyDown={(e) => {
              const next = index + (e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0);
              if (next === index) return;
              e.preventDefault();
              timeline.current?.querySelectorAll('button')[next]?.focus();
            }}>
            <span className="num">{index < active ? '✓' : index+1}</span>
            {marker&&<span className="run-cue" aria-hidden="true">{marker.role==='Call'?'Call':marker.role==='Completion'?'Handle':marker.role==='Result focus'?'Focus':'Both'}</span>}
            {expanded&&!ordered&&<span className="trace-name" aria-hidden="true">{atlas.node(item.componentId).shortTitle}</span>}
            {ordered && <span><b>{item.title}</b><small>{item.summary}</small><small>{item.epistemicLabel} · {edge?.condition ?? 'End'}</small></span>}
          </button>
        </li>;
      })}
    </ol>
    <SimulationLink/>
    </div>
    <div className="trace-story" data-layer={atlas.node(event.componentId).layer}>
    <div className="trace-context">
      {(!expanded||current.route!=='explore')&&<Handoff />}
      {current.route !== 'explore' && <button type="button" className="text-link view-on-map"
        onClick={() => dispatch({type:'view',projection:'layer'})}><Icon name="layers" />View on map</button>}
      <CodePreview expanded={expanded} />
    </div>
    <div className="narration">
      <div>
        <h3><span>Reference · {String(active+1).padStart(2,'0')}</span>{event.title}</h3>
        <p>{event.summary}</p>
        {expanded && current.route==='explore' && <div className="trace-detail">
          <Handoff />
          {link && <button type="button" className="text-link" onClick={()=>dispatch({type:'select',id:link.id})}>
            <Icon name="inspector" size={15}/>{link.label}
          </button>}
        </div>}
        <small className="trust-caption">{event.epistemicLabel} · {link?.condition ?? 'Trace complete'}</small>
      </div>
      <div className="actions">
        <span className="safety">Simulation only · No code runs</span>
        <EvidenceButton id={event.id} label="Evidence" />
        <button type="button" onClick={e => { e.currentTarget.focus({preventScroll:true}); dispatch({ type: 'pause' }); show(true); }}>Conditions</button>
        {end && <button type="button" onClick={() => dispatch({ type: 'navigate', route: 'learn' })}>Knowledge check</button>}
      </div>
    </div>
    </div>
    <Artifacts key={event.id} id={event.id} />
    {details && <Conditions close={()=>show(false)}/>}
  </div>;
}

export function Workpad({ children,walk }: { children: React.ReactNode; walk():void }) {
  const { atlas, current, dispatch } = useBench();
  const lab = !!atlas.chapter && current.lower!=='trace';
  const visual=lab&&current.lower==='model';
  const [expanded, expand] = useState(false);
  const area = useRef<HTMLElement>(null);
  const last = useRef(current.lower);
  useEffect(() => {
    if (last.current !== current.lower && area.current) area.current.scrollTop = 0;
    last.current = current.lower;
  },[current.lower]);
  return <section className="surface workpad" aria-label="Trace and simulation" id="workpad"
      data-lab={lab} data-expanded={expanded} ref={area}>
    <div className="bar pad-heading" data-visual={visual}>
      <div className="actions button-tabs">
        {atlas.chapter && <button type="button" data-action="simulation" aria-pressed={current.lower === 'simulation'}
          onClick={() => dispatch({ type:'pane',pane:'simulation' })}><Icon name="code"/><span>Code<span className="optional-word"> playground</span></span></button>}
        {atlas.chapter && <button type="button" data-action="model" aria-label="Visual simulator" aria-pressed={visual}
          onClick={()=>dispatch({type:'model'})}><Icon name="lab"/>Simulator</button>}
        <button type="button" data-action="trace" aria-pressed={current.lower === 'trace'}
          onClick={() => dispatch({ type: 'pane', pane: 'trace' })}><Icon name="trace" />{tabsLabel.trace}</button>
        {!atlas.chapter && <button type="button" data-action="simulation" aria-pressed={current.lower === 'simulation'}
          onClick={() => dispatch({ type: 'pane', pane: 'simulation' })}><Icon name="code" />{tabsLabel.simulation}</button>}
      </div>
      {current.lower==='trace' && <Playback walk={walk}/>}
      {lab && <LabActions/>}
      {!lab && current.lower === 'simulation' && <><StepButton/><span className="safety">Simulation only · No code runs</span></>}
      <button type="button" className="pad-expand" aria-label={expanded ? 'Restore workbench' : 'Expand workbench'} title={expanded ? 'Restore workbench' : 'Expand workbench'}
        aria-pressed={expanded} onClick={() => expand(!expanded)}><Icon name={expanded ? 'close' : 'expand'} size={16}/></button>
    </div>
    {current.lower === 'trace' ? <Trace expanded={expanded}/> : visual ? <VisualLab/> : lab ? <Lab/> : children}
  </section>;
}
