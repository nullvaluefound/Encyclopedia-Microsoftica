import {ActivityLink} from './ActivityLink';
import { focusNextFrame } from './focus';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {labLanguages} from '../../domain/content/catalog-schema.ts';
import type {Language} from '../../domain/simulation/recognizer.ts';
import {statement} from '../../domain/simulation/program.ts';
import {actionName,clientPoint,ready,surfaceText,windowSteps,
  type Gesture,type Policy,type Spot,type WindowSnapshot,type WindowStep} from '../../domain/simulation/window-loop.ts';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/window-loop.css';

const languages={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
const areas=['Input','Queue','Loop','Procedure','Paint'] as const;
type Props={
  sample:WindowSnapshot;language:Language;launch?(language:Language):ReactNode;
  inspect(topic:string,id:string):void;choose(id:string):void;
};
type Trace={label:string;steps:WindowStep[];policy:Policy;accept:boolean};
const labs=[['keyboard','Translate a key'],['painting','Combine regions'],['window-shutdown','Exit the loop']] as const;

function Drawing({step,view,send,locked}:{step:WindowStep;view:WindowSnapshot;locked:boolean;send(gesture:Gesture):void}){
  const [point,aim]=useState(()=>clientPoint(view,.5,.5));
  const {title,width,height}=view;
  const {letter,point:mark}=step.drawn;
  const unit=Math.min(width,height)/10;
  const [cursor,track]=useState<Spot|null>(null);
  const [focused,focus]=useState(false);
  const target=cursor??point;
  const coord=(x:number,y:number,el:HTMLElement)=>{
    const rect=(el.querySelector('svg')??el).getBoundingClientRect();
    return clientPoint(view,(x-rect.left)/rect.width,(y-rect.top)/rect.height);
  };
  return <>
    <div className="loop-stage">
      {step.status==='Live'||(step.status==='Destroying'&&step.handling==='WM_CLOSE')?
        <div className="loop-window" style={{width:'min(100%, '+Math.max(90,Math.min(405,222*width/height))+'px)'}}>
          <div className="loop-caption" title={title}><Icon name="pc" size={15}/><b>{title}</b></div>
          <button type="button" className="loop-client" aria-label="Place marker in client area" aria-describedby="loop-help"
            aria-disabled={locked} onPointerMove={e=>{if(!locked&&e.pointerType!=='touch')track(coord(e.clientX,e.clientY,e.currentTarget));}}
            onPointerLeave={()=>track(null)} onFocus={()=>focus(true)} onBlur={()=>focus(false)}
            onKeyDown={e=>{
              if(locked||e.ctrlKey||e.metaKey||e.altKey)return;
              const n=e.shiftKey?10:1;
              const next={
                ArrowLeft:{...point,x:Math.max(0,point.x-n)},ArrowRight:{...point,x:Math.min(width-1,point.x+n)},
                ArrowUp:{...point,y:Math.max(0,point.y-n)},ArrowDown:{...point,y:Math.min(height-1,point.y+n)},
                Home:{x:0,y:0},End:{x:width-1,y:height-1},
              };
              if(!Object.hasOwn(next,e.key))return;
              e.preventDefault();track(null);aim(next[e.key as keyof typeof next]);
            }}
            onClick={e=>{
              if(locked)return;
              const where=e.detail?coord(e.clientX,e.clientY,e.currentTarget):point;
              track(null);aim(where);send({kind:'click',point:where});
            }}>
            <svg viewBox={'0 0 '+width+' '+height} aria-hidden="true">
              <defs><pattern id="loop-grid" width={unit} height={unit} patternUnits="userSpaceOnUse">
                <path d={'M '+unit+' 0 H0 V'+unit} fill="none" stroke="var(--control)" strokeWidth={unit/28}/>
              </pattern></defs>
              <rect width={width} height={height} fill="url(#loop-grid)"/>
              {step.region!=='Clean'&&<rect x="1" y="1" width={width-2} height={height-2}
                className="loop-clip" strokeWidth={unit/4} fill="none" strokeDasharray={unit*.64}/>}
              {letter&&<text x={width/2} y={height/2+.95*unit} textAnchor="middle" fontWeight="bold" fill="var(--link)" fontSize={unit*4}>{letter}</text>}
              {mark&&<g className="loop-mark" transform={'translate('+mark.x+' '+mark.y+')'}>
                <circle r={unit*.57} strokeWidth={unit/9}/><circle r={unit*.18} fill="currentColor"/>
                <path d={'M-'+unit+' 0H'+unit+' M0 -'+unit+'V'+unit} strokeWidth={unit/14}/>
              </g>}
              {!locked&&(cursor||focused)&&<circle cx={target.x} cy={target.y} r={unit*.62} stroke="var(--warning)"
                strokeWidth={unit/8} strokeDasharray={unit*.31} fill="none"/>}
            </svg>
          </button>
        </div>:
        <div className="loop-away"><Icon name="pc" size={28}/><b>{step.status==='Exited'?'Message loop exited':'Window removed'}</b>
          <small>{step.status==='Exited'?'WM_QUIT · exit code 0':step.status==='Destroyed'?'HWND expired':'DestroyWindow in progress'}</small></div>}
    </div>
    <div className="loop-bounds">
      <span>{width} × {height} px</span>
      {step.status==='Live'?<span aria-live={cursor?'off':'polite'}>Aim · {target.x}, {target.y}</span>:<span>{step.status==='Exited'?'Loop exited':'Closing'}</span>}
      <span>HWND · {step.status==='Exited'?'Expired':step.status}</span>
    </div>
    <small id="loop-help">Click in the grid or focus it, aim with arrows and press Enter. Shift moves 10 pixels. Home and End choose opposite corners.</small>
  </>;
}

function Messages({step}:{step:WindowStep}){
  const cells=[['Queue',step.queue.join(' → ')||'Empty'],['MSG',step.record??'—'],['WndProc',step.handling??'—'],
    ['Update region',step.status==='Live'?(step.region==='Drawing'?'Validated':step.region):'—']];
  return <div className="loop-traffic">
    <fieldset className="loop-areas" aria-label="Event stages">
      {areas.map(name=><span key={name} aria-current={step.area===name?'step':undefined}>{name}</span>)}
    </fieldset>
    <dl className="loop-records">
      {cells.map(([name,value])=><div key={name} data-active={!!value&&value!=='Empty'&&value!=='—'&&value!=='Clean'}>
        <dt>{name}</dt><dd>{value}</dd>
      </div>)}
    </dl>
  </div>;
}

function stateLabels(step:WindowStep){
  if(step.status!=='Live')return {stored:step.status==='Destroying'?surfaceText(step.data):'—',
    pixels:step.status==='Destroying'&&step.handling==='WM_CLOSE'?surfaceText(step.drawn):'Off screen'};
  return {stored:surfaceText(step.data),pixels:surfaceText(step.drawn)};
}

export default function WindowLoop({sample,language,inspect,choose,launch}:Props){
  const {env,state,atlas}=useBench();
  const [policy,set]=useState<Policy>({translate:true,invalidate:true});
  const [accept,confirm]=useState(true);
  const [trace,record]=useState<Trace>();
  const [at,seek]=useState(0);
  const [speed,rate]=useState(1);
  const [playing,play]=useState(false);
  const [binding,bind]=useState(language);
  const [resetId,resetView]=useState(0);
  const [notice,notify]=useState('');
  const result=useRef<HTMLElement>(null);
  const events=useRef<HTMLElement>(null);
  const first=useRef<HTMLButtonElement>(null);
  const step=trace?.steps[at]??ready;
  const end=trace?trace.steps.length-1:0;
  const done=at===end;
  const locked=!done||step.status!=='Live';
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const ref=atlas.directory.index.get('source.atlas.'+step.source);
  const primary=atlas.directory.index.get('component.'+step.component);
  const programs=atlas.directory.catalog?.programs??[];
  const op=step.op;
  const call=op&&programs.find(p=>p.calls.some(c=>c.op===op))?.calls.find(c=>c.op===op);
  const {stored,pixels}=stateLabels(step);
  function move(index:number){
    play(false);notify('');seek(index);
    if(trace&&index<end){set(trace.policy);confirm(trace.accept);}
  }
  function show(part:'events'|'trace'){
    const area=part==='trace'?result.current:events.current;
    if(!area)return;
    area.focus({preventScroll:true});
    area.scrollIntoView({block:'nearest'});
  }
  function send(event:Gesture){
    if(locked){
      notify(done?'Reset the sample to start a new window.':'Finish this event or reset the sample first.');
      play(false);
      show('trace');return;
    }
    const steps=windowSteps(step,event,policy);
    if(!steps.length)return;
    record({label:actionName(event),steps,policy,accept});
    play(false);seek(0);notify('');
    focusNextFrame(()=>{
      first.current?.focus({preventScroll:true});
      if(result.current&&(innerWidth<821||first.current&&first.current.getBoundingClientRect().top<60))result.current.scrollIntoView({block:'start'});
    });
  }
  useEffect(()=>{
    if(!playing)return;
    if(manual||done||document.hidden){play(false);return;}
    return env.later(()=>seek(at+1),2400/speed);
  },[playing,at,done,env,manual,speed]);
  useEffect(()=>{
    function visibility(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',visibility);
    return ()=>document.removeEventListener('visibilitychange',visibility);
  },[]);
  return <div className="window-loop" data-static={!!manual}>
      <ActivityLink to={{type:'experiment',id:'messages'}} pause={()=>play(false)}/>
    <div className="loop-head">
      <div><strong>{sample.title}</strong> · {sample.which} · Line {sample.line} · {languages[language]}</div>
      {launch?launch(language):<small>Simulation only · Your draft and score stay the same.</small>}
      <button type="button" onClick={()=>{
        play(false);notify('');record(undefined);seek(0);resetView(n=>n+1);
        set({translate:true,invalidate:true});confirm(true);
        focusNextFrame(()=>show('events'));
      }}><Icon name="reset" size={15}/>Reset sample</button>
    </div>
    <div className="loop-work">
      <section className="loop-inputs" tabIndex={-1} aria-label="Sample window" ref={events}>
        <Drawing step={step} locked={locked} view={sample} key={resetId} send={send}/>
        <div className="loop-keys">
          {(['a','b'] as const).map(letter=><button type="button" key={letter} aria-disabled={locked} onClick={()=>send({kind:'key',letter})}>
            Key {letter.toUpperCase()}</button>)}
          <button type="button" aria-disabled={locked} onClick={()=>send({kind:'redraw'})}><Icon name="chart" size={15}/>Repaint</button>
          <button type="button" aria-disabled={locked} onClick={()=>send({kind:'close',confirm:accept})}>
            <Icon name="close" size={15}/>Close sample</button>
        </div>
        <fieldset disabled={locked} className="loop-options"><legend>For the next event</legend>
          <label><input type="checkbox" checked={policy.translate} onChange={e=>set({...policy,translate:e.target.checked})}/>Translate keys</label>
          <label><input type="checkbox" checked={policy.invalidate} onChange={e=>set({...policy,invalidate:e.target.checked})}/>Request repaint after input</label>
          <label><input type="checkbox" checked={accept} onChange={e=>confirm(e.target.checked)}/>Accept close requests</label>
        </fieldset>
        {locked&&<small>{done?'Use Reset sample to try another window.':'Finish or reset this event to try another.'}</small>}
      </section>
      <section className="loop-output" tabIndex={-1} ref={result} aria-label="Event trace">
        <div className="loop-scrub">
          <strong>{trace?.label??'Event trace'}</strong>
          <select disabled={!trace} aria-label="Message step" value={at} onChange={e=>move(+e.currentTarget.value)}>
            {trace?trace.steps.map((item,i)=><option key={item.heading} value={i}>{i+1} · {item.heading}</option>):<option value={0}>Choose an event</option>}
          </select>
        </div>
        <div className="loop-row loop-nav">
          <button type="button" aria-label="Previous message step" disabled={!at} title="Previous message step" onClick={()=>move(at-1)}>
            <Icon name="back" size={16}/></button>
          <button type="button" ref={first} disabled={!trace} className="primary" onClick={()=>move(done?0:at+1)}>
            <Icon name={done&&trace?'turn':'step'} size={15}/>{done&&trace?'Rewind':'Step'}</button>
          {!manual&&<>
            <button type="button" disabled={!trace} onClick={()=>{
              if(done)move(0);
              notify('');play(!playing);
            }}><Icon name={playing?'pause':'play'} size={15}/>{playing?'Pause':done&&trace?'Replay':'Play'}</button>
            <select aria-label="Event playback speed" value={speed} onChange={e=>rate(+e.currentTarget.value)}>
              {[.5,1,1.5,2].map(x=><option key={x} value={x}>{x}×</option>)}
            </select>
          </>}
          <button type="button" disabled={!trace} aria-disabled={done} onClick={()=>{if(!done)move(end);}}>Finish event</button>
        </div>
        <div className="loop-surface">
          <div><small>App data</small><b>{stored}</b></div>
          <Icon name="next" size={16}/>
          <div data-synced={stored===pixels}><small>Display</small><b>{pixels}</b></div>
        </div>
        <Messages step={step}/>
        <div className="loop-info" role="status" aria-atomic="true">
          <div><b>{trace?'Step '+(at+1)+' of '+(end+1):'Ready'}</b> · {step.area}</div>
          <h3>{step.heading}</h3>
          <p>{step.detail}</p>
          {notice&&<strong>{notice}</strong>}
          {call&&<div className="loop-binding"><small>{languages[binding]} · Prepared call</small><code>{statement(call,binding,
            op==='askExit'||op==='markRect'?[0]:[])}</code></div>}
        </div>
        <div className="loop-row">
          {trace&&<button type="button" className="loop-jump" onClick={()=>{play(false);show('events');}}>
            <Icon name="up" size={14}/>Sample window</button>}
          <select aria-label="Message code language" title="Language for the prepared calls" value={binding} onChange={e=>{play(false);bind(e.currentTarget.value as Language);}}>
            {labLanguages.map(key=><option value={key} key={key}>{languages[key]}</option>)}
          </select>
          {primary?.kind==='component'&&<button type="button" onClick={()=>inspect(step.topic,step.component)}>
            <Icon name="layers" size={15}/>{primary.title}</button>}
          {ref?.kind==='source'&&<a target="_blank" rel="noreferrer" href={ref.url} onClick={()=>play(false)}>
            <Icon name="source" size={15}/>{ref.title}<span className="sr"> (opens in new tab)</span></a>}
        </div>
        {manual&&<small>Manual playback · Use Step or choose a message step.</small>}
      </section>
    </div>
    <details className="loop-notes" onToggle={e=>{if(e.currentTarget.open)play(false);}}>
      <summary>How this simulation works · Related labs</summary>
      <p>The lab takes a copy of the last visible window up to the chosen step. Before stepping, it previews the last visible window in the recognized draft or starter. It adds a sample procedure, a focused client and a completed first paint. Try turning off translation, then send a key. Turn off automatic repainting and move the marker. What changes when you request a repaint?</p>
      <p>Each event starts after the last one finishes. A click is a press and release at one location. The two keys use a US layout with no modifiers, Caps Lock, repeats or input method. Only the last letter and marker are kept. The grid and aim are guides. The display represents client drawing before desktop composition. No actual Windows events are collected.</p>
      <p>Queue shows selected work awaiting retrieval. An invalid region is shown separately. MSG shows the current loop record. WndProc shows the innermost illustrated handler. This is one possible order. Other input, errors, default work, nested messages and thread scheduling are omitted.</p>
      <p>The code lines reuse the prepared bindings from the labs. In this scene h and hwnd refer to the same window. Here areas[0] covers the whole client. The sample checks retrieval results and uses the drawing context from BeginPaint. Reset or closing this panel discards the interaction. Opening a related lab leaves this scene.</p>
      <div className="loop-row">
        {labs.map(([id,label])=><button type="button" key={id} onClick={()=>choose(id)}><Icon name="lab" size={16}/>{label}</button>)}
      </div>
    </details>
  </div>;
}
