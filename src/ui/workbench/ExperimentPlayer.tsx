import { useEffect, useMemo, useRef, useState } from 'react';
import { choices, comparisonInput, differences, trial, type Trial } from '../../application/experiment.ts';
import type { RunInputs } from '../../application/run-history.ts';
import { fileGuide } from '../../domain/content/file-open.ts';
import { focusAfterOpen, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { TrialScene } from './TrialScene';
import { useBench } from './session';

const stops=['Input','Call','Model','Result'];
const last=stops.length-1;
type Actions={inspect(id:string,evidence?:boolean):void};
function Lane({side,run,phase,inspect}:{side:'A'|'B';run:Trial;phase:number}&Actions){
  const {atlas}=useBench();
  const lab=atlas.chapter?.lab;
  const node=atlas.node(run.focus);
  const {reading}=run;
  return <section className="trial" data-trial={side} aria-label={side==='A'?'A · Current draft':'B · Comparison'}>
    <div className="trial-heading">
      <i>{side}</i>
      <b>{side==='A'?'Current draft':'Comparison'}</b>
      <span>{run.label}</span>
    </div>
    <div className="trial-source" data-phase={phase}>
      <div data-active={phase===0}>
        <small>Ln {reading.input.range.line}</small>
        <code>{reading.input.code}</code>
        {lab&&reading.secondary&&<>
          <small>Ln {reading.secondary.range.line} · {reading.secondary.name}</small>
          <code>{reading.secondary.code}</code>
        </>}
      </div>
      <span className="trial-arrow" aria-hidden="true"><Icon name="next" size={16}/></span>
      <div data-active={phase===1}>
        <small>Ln {reading.call.range.line}</small>
        <code>{reading.call.code}</code>
      </div>
    </div>
    <div className="trial-figure" key={run.value+'-'+run.factor}>
      {phase>=2?<TrialScene lab={lab} trial={run} phase={phase}/>:<div className="trial-setup" data-phase={phase}>
        <div><Icon name="code" size={28}/><span>{reading.fragment.example.title}</span></div>
        <span className="trial-wire" aria-hidden="true"><i/></span>
        <div><Icon name={lab?.helper?'lab':'blocks'} size={28}/><span>{atlas.node(atlas.labAnchor).shortTitle}</span></div>
      </div>}
    </div>
    {phase===last&&<div className="trial-answer">
      <Outcome status={run.status}/>
      <code>{run.output}</code>
      <p>{run.explanation}</p>
      <button type="button" className="text-link" onClick={()=>inspect(node.id)}>
        Inspect {node.shortTitle}<Icon name="next" size={15}/>
      </button>
    </div>}
  </section>;
}

type PlayerOptions={close():void;initial?:RunInputs|undefined};

function Comparison({base,close,initial}:{base:Trial}&PlayerOptions){
  const {atlas,env,state,current,dispatch}=useBench();
  const lab=atlas.chapter?.lab;
  const guide=lab?.guide??fileGuide;
  const calc=lab?.calculation;
  const sample=base.reading.fragment.example;
  const manual=state.discrete||state.reduced||!!state.study.preferences?.reduceMotion;
  const [phase,setPhase]=useState(0);
  const [playing,play]=useState(!manual);
  const [stopped,pauseAnimation]=useState(false);
  const controls=useRef<HTMLDivElement>(null);
  const [speed,pace]=useState(state.speed);
  const [value,choose]=useState(()=>initial?.value??comparisonInput(atlas,base));
  const [entry,edit]=useState<string|null>(null);
  const [factor,adjust]=useState(initial?.factor??base.factor);
  const [pending,setPending]=useState<string|null>(null);
  const extra=calc&&'factor'in calc?calc.factor:undefined;
  const optional=useMemo(()=>trial(atlas,sample,state.draft,value,factor),[atlas,sample,state.draft,value,factor]);
  const validChange=!!optional&&optional.text!==base.text&&entry===null&&pending===null;
  const end=phase===last;
  const running=playing&&!end&&!manual;
  useEffect(()=>{
    if(manual||end)play(false);
    if(!running)return;
    return env.later(()=>setPhase(phase+1),2400/speed);
  },[manual,running,env,phase,speed,end]);
  useEffect(()=>{
    const hidden=()=>{if(document.hidden&&running){play(false);pauseAnimation(true);}};
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[running]);
  function move(index:number){
    if(index<0||index>last)return;
    play(false);
    pauseAnimation(false);
    setPhase(index);
  }
  function change(text:string){
    edit(null);
    choose(text);
    move(last);
  }
  function apply(){
    if(!optional||!validChange)return;
    close();
    dispatch({type:'edit',text:optional.text});
    dispatch({type:'simulate',validateOnly:false});
    focusNextFrame(()=>{
      const output=document.querySelector<HTMLElement>('#workpad .model-readout, #workpad .result');
      output?.focus({preventScroll:true});
      output?.scrollIntoView({block:'nearest'});
    });
  }
  function inspect(id:string,sources=false){
    close();
    dispatch({type:'select',id,sources});
    focusAfterOpen('context');
  }
  const scene=[guide.input,lab?.assumption??'The first reader opens an existing local file. Now a second, otherwise compatible reader requests access.',
    guide.result,optional?differences(base,optional):'Check the comparison input.'][phase];
  return <div className="experiment-player" data-manual={manual} data-running={running} data-paused={stopped&&!manual&&!end}
    style={{'--trial-speed':speed} as React.CSSProperties}>
    <div className="trial-intro">
      <h3>{lab?.helper?'Teaching helper · ':''}{atlas.call}</h3>
      <span>Simulation only · No code runs</span>
    </div>
    <div className="trial-controls" ref={controls}>
      <nav className="trial-stages" aria-label="Experiment steps">
        {stops.map((name,index)=><button type="button" key={name} aria-current={phase===index?'step':undefined}
          aria-label={name} onClick={()=>move(index)}><i aria-hidden="true">{index+1}</i>{name}</button>)}
      </nav>
      <div className="trial-playback">
        <button type="button" className="primary" disabled={manual} onClick={()=>{
          pauseAnimation(running);
          if(end){
            setPhase(0);
            const dialog=controls.current?.closest('dialog');
            if(dialog)dialog.scrollTop=0;
          }
          play(!running);
        }}><Icon name={running?'pause':'play'} size={14}/>{running?'Pause':end?'Replay':'Play'}</button>
        <button type="button" title="Previous step" aria-label="Previous step"
          aria-disabled={phase===0} onClick={()=>move(phase-1)}><Icon name="back" size={16}/></button>
        <button type="button" title="Next step" aria-label="Next step"
          aria-disabled={end} onClick={()=>move(phase+1)}><Icon name="next" size={16}/></button>
        <select aria-label="Animation speed" disabled={manual} value={speed} onChange={e=>pace(Number(e.target.value))}>
          {[0.5,1,2].map(s=><option key={s} value={s}>{s}×</option>)}
        </select>
      </div>
    </div>
    <p role="status" className="trial-caption">
      {manual&&<b>Step manually · </b>}{scene}
      {end&&optional&&<span className="sr"> A · {base.status} · {base.output}. B · {optional.status} · {optional.output}.</span>}
    </p>
    <div className="trial-pair">
      <Lane side="A" phase={phase} run={base} inspect={inspect}/>
      {optional?<Lane side="B" phase={phase} run={optional} inspect={inspect}/>:<p role="alert" className="warning">
        This value cannot fit the current example. Shorten the draft or select another value. Your code is unchanged.
      </p>}
    </div>
    <fieldset className="trial-change">
      <legend>Change B · {lab?.parameter??'Sharing'}</legend>
      <div className="trial-inputs">
        <div className="actions">
          {choices(atlas).map(option=><button key={option.value} type="button"
            aria-pressed={entry===null&&value===option.value} onClick={()=>change(option.value)}>
            {option.label}
          </button>)}
        </div>
        {calc&&<div className="input-scale">
          <span>{calc.min}</span>
          <input type="range" min={calc.min} max={calc.max} value={value} aria-label="Adjust comparison"
            onChange={e=>change(e.target.value)}/>
          <span>{calc.max}</span>
          <input inputMode="numeric" maxLength={8} className="numeric-choice" aria-label="Comparison value"
            value={entry??value} aria-invalid={entry!==null} onChange={e=>{
              const text=e.target.value;
              if(/^(0|[1-9][0-9]{0,7})$/.test(text)&&Number(text)>=calc.min&&Number(text)<=calc.max)change(text);
              else {play(false);pauseAnimation(false);edit(text);}
            }}/>
        </div>}
      </div>
      {entry!==null&&calc&&<p role="alert" className="warning">Enter a whole number from {calc.min} to {calc.max}. B still shows {value}.</p>}
      {extra&&factor!==undefined&&<>
        <div className="trial-inputs trial-factor">
          <span>Change B · {extra.name}</span>
          <div className="input-scale">
            <span>{extra.min}</span>
            <input type="range" min={extra.min} max={extra.max} value={factor} aria-label={'Adjust comparison '+extra.name}
              onChange={e=>{adjust(e.target.value);setPending(null);move(last);}}/>
            <span>{extra.max}</span>
            <input inputMode="numeric" maxLength={8} className="numeric-choice" aria-label={'Comparison '+extra.name}
              value={pending??factor} aria-invalid={pending!==null} onChange={e=>{
                const text=e.target.value;
                if(/^(0|[1-9][0-9]{0,7})$/.test(text)&&Number(text)>=extra.min&&Number(text)<=extra.max){
                  adjust(text);setPending(null);move(last);
                }else{play(false);pauseAnimation(false);setPending(text);}
              }}/>
          </div>
        </div>
        {pending!==null&&<p role="alert" className="warning">Use {extra.min}–{extra.max} for {extra.name}. B still shows {factor}.</p>}
      </>}
    </fieldset>
    <div className="trial-apply">
      <button type="button" className="text-link" onClick={()=>inspect(current.exampleId,true)}><Icon name="book" size={16}/>Example evidence</button>
      <small>Only applying B changes your draft.</small>
      <button type="button" className="primary" disabled={!validChange} onClick={apply}>
        <Icon name="code" size={16}/>Apply B and simulate
      </button>
    </div>
  </div>;
}

export default function ExperimentPlayer({close,initial}:PlayerOptions){
  const {atlas,state,current}=useBench();
  const base=trial(atlas,atlas.example(current.exampleId),state.draft);
  return base?<Comparison base={base} close={close} initial={initial}/>:<p role="alert">Validate your draft to compare two inputs.</p>;
}
