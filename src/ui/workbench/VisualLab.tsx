import { ExperimentButton } from './ExperimentButton';
import { ResultButton } from './ResultButton';
import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { readLab } from '../../domain/simulation/recognizer.ts';
import { EvidenceButton } from './Controls';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { RunHistoryButton } from './RunHistoryButton';
import { BreakableName } from './BreakableName';
import { Visual } from './ModelVisual';
import { FigureZoom } from './FigureZoom';
import { AnimateResult } from './AnimateResult';
import { RangeButton } from './RangeButton';
import { useBench } from './session';

type Choice = {value:string; index:number;factor?:string|undefined};
export function Presets({ choice, prepare }: {choice:Choice|null;prepare?():void}) {
  const {atlas,dispatch}=useBench();
  const lab=atlas.chapter?.lab;
  if(!lab) return null;
  return <fieldset className="actions options" aria-label={lab.parameter}>
    {lab.options.map((option,index)=><button type="button" key={option.value} disabled={!choice}
      aria-pressed={choice?.index===index} title={lab.parameter+' · '+option.value} onClick={()=>{
        if(choice && choice.index!==index){prepare?.();dispatch({type:'option',index});}
      }}>{option.label}</button>)}
  </fieldset>;
}
function Numbers({current,calc,parameter,part='argument'}:{current:string;calc:{min:number;max:number};parameter:string;part?:'argument'|'factor'}){
  const {dispatch}=useBench();
  const [draft,set]=useState<string|null>(null);
  const valid=(s:string)=>/^(0|[1-9][0-9]{0,7})$/.test(s)&&Number(s)>=calc.min&&Number(s)<=calc.max;
  const update=(value:string)=>{
    if(valid(value)){dispatch({type:part,value});set(null);}
    else set(value);
  };
  return <>
    <div className="input-scale">
      <input type="range" min={calc.min} max={calc.max} value={current}
        aria-label={'Adjust '+parameter} onChange={e=>update(e.target.value)}/>
      <input className="numeric-choice" aria-label={parameter} inputMode="numeric" value={draft??current}
        maxLength={8} aria-invalid={draft!==null} onChange={e=>update(e.target.value)}
        onBlur={()=>set(null)} onKeyDown={e=>{if(e.key==='Escape'||e.key==='Enter')set(null);}}/>
    </div>
    {draft!==null&&<small className="warning" role="status">Enter {calc.min}–{calc.max}. The last valid value is {current}.</small>}
  </>;
}
function Frame({children,panel}:{children:ReactNode;panel?:'inputs'|'result'|'both'}) {
  return <div className="visual-model" data-view="model" data-panel={panel}>{children}</div>;
}
function insetHeight(){
  const header=document.querySelector<HTMLElement>('.workbench-tour')??document.querySelector<HTMLElement>('.context-strip');
  return header&&getComputedStyle(header).position==='sticky'?header.offsetHeight+(parseFloat(getComputedStyle(header).top)||0):0;
}
function showPanel(panel:HTMLElement|null){
  if(!panel||document.querySelector('dialog[open]'))return;
  panel.focus({preventScroll:true});
  window.scrollBy({top:panel.getBoundingClientRect().top-insetHeight()-6,behavior:'instant'});
}
export function VisualLab() {
  const {atlas,current,state,dispatch}=useBench();
  const lab=atlas.chapter?.lab;
  const [guess,predict]=useState<{value:string;input:string}|null>(null);
  const language=atlas.example(current.exampleId);
  const readout=useRef<HTMLElement>(null);
  const controls=useRef<HTMLElement>(null);
  // Tie the compact input view to this exact result. A fresh run
  // always presents its own diagram, and never drops the live controls.
  const [editing,edit]=useState<typeof state.labResult>();
  const panel=!state.labResult?.outcome?'both':editing===state.labResult?'inputs':'result';
  useLayoutEffect(()=>{
    if(!state.labResult?.outcome)return;
    const target=panel==='inputs'?controls.current:readout.current;
    if(!target)return;
    target.scrollTop=0;
    if(target.querySelector('.switch-model-panel')?.getClientRects().length)showPanel(target);
  },[state.labResult,panel]);
  const parsed=lab&&readLab(lab,language.language,state.draft);
  if(!lab||!parsed)return null;
  const calc=lab.calculation;
  const status=state.labResult?.outcome;
  const factor=calc&&'factor'in calc?calc.factor:undefined;
  const chosen=parsed.ok?{value:parsed.ir.argument,index:parsed.index,factor:parsed.ir.factor}:null;
  const back=<button type="button" className="text-link" onClick={()=>dispatch({type:'pane',pane:'simulation'})}>
    <Icon name="code" size={15}/>Edit {language.title}</button>;
  if(!chosen||!parsed.ok) return <Frame><section className="model-controls">
    <h3>Check the code first</h3><p role="alert">Line {parsed.ok?1:parsed.error.line} · {!parsed.ok && parsed.error.message}</p>
    <p>Use the editor to fix this draft or reset it to the example. The controls preserve your current text.</p>
    <div className="actions">{back}<RunHistoryButton label/></div>
  </section></Frame>;
  const predictionEnabled=chosen.index>=0 && (!factor||chosen.factor===String(factor.initial));
  const currentGuess=predictionEnabled&&guess?.input===chosen.value?guess.value:'';
  const isRight=currentGuess===status?.output;
  return <Frame panel={panel}>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scroll region */}
    <section className="model-controls" aria-label="Model inputs" ref={controls} tabIndex={0}>
      {status&&<button className="switch-model-panel" type="button" onClick={()=>edit(undefined)}>
        <Icon name="caret" size={14}/>Current result</button>}
      <div className="bar"><h3>{lab.title}</h3><span className="model-notice">Simulation only</span></div>
      <p>{lab.task}</p>
      <Presets choice={chosen}/>
      <div className="input-key">{lab.parameter} · <b>{chosen.value}</b>{calc&&<span>{calc.min} – {calc.max}</span>}</div>
      {calc&&<Numbers current={chosen.value} calc={calc} parameter={lab.parameter}/>}
      {factor&&chosen.factor!==undefined&&<>
        <div className="input-key">{factor.name} · <b>{chosen.factor}</b><span>{factor.min} – {factor.max}</span></div>
        <Numbers current={chosen.factor} calc={factor} parameter={factor.name} part="factor"/>
        <button type="button" className="default-factor" disabled={chosen.factor===String(factor.initial)}
          onClick={()=>dispatch({type:'factor',value:String(factor.initial)})}>
          <Icon name="reset" size={14}/>Reference {factor.name} · {factor.initial}
        </button>
      </>}
      <div className="actions">{back}<EvidenceButton id={language.id} label="Evidence"/></div>
    </section>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scroll region */}
    <section className="model-readout" aria-label="Visual result" ref={readout} tabIndex={0}>
      {status&&<div className="model-selected">
        <button type="button" className="switch-model-panel" onClick={()=>edit(state.labResult)}>
          <Icon name="filter" size={14}/>Change inputs</button>
        <span>{lab.parameter} · {chosen.value}{factor&&' / '+factor.name+' · '+chosen.factor}</span>
      </div>}
      <div className="bar"><b><BreakableName name={lab.call}/></b>
        <div className="actions"><RunHistoryButton label/>{status?<AnimateResult/>:<small>{lab.helper?'Teaching helper':'Teaching model'}</small>}</div>
      </div>
      {status ? <>
        <div role="status" className="outcome-summary">
          {currentGuess && <p className={isRight?'positive':'warning'}>{isRight?'Correct prediction':'Your prediction · '+currentGuess}</p>}
          <Outcome status={status.status}>{status.status} · {status.output}</Outcome>
        </div>
        <FigureZoom key={status.key} title={lab.title} summary={status.status+' · '+status.output} notes={status.explanation}>
          <Visual lab={lab} choice={chosen}/>
        </FigureZoom>
        <p>{status.explanation}</p>
        <div className="actions">
          <RangeButton/>
          <ExperimentButton/>
          <ResultButton/>
          <button type="button" className="text-link" onClick={()=>dispatch({type:'select',id:'component.'+status.focus})}>
            Inspect {atlas.node('component.'+status.focus).shortTitle}<Icon name="next" size={14}/></button>
          <button type="button" className="text-link" title="Follow the reference trace" onClick={()=>dispatch({type:'step',index:0,reveal:true})}>
            <Icon name="trace" size={16}/>Trace request</button>
          <small>The trace follows the lesson’s reference example.</small>
        </div>
      </>:<>
        <p>{lab.assumption}</p>
        {predictionEnabled && <label className="predict"><span className="sr">Predict the output</span>
          <select aria-label="Predict the output" value={currentGuess} onChange={e=>predict({input:chosen.value,value:e.target.value})}>
            <option value="">Choose a prediction (optional)</option>
            {[...lab.options].sort((a,b)=>a.output<b.output?-1:1).map(o=><option key={o.value} value={o.output}>{o.output}</option>)}
          </select>
        </label>}
        <button className="preview-run" type="button" onClick={()=>dispatch({type:'simulate',validateOnly:false})}>
          <Icon name="play" size={15}/>{state.stale?'Refresh model':'Simulate and reveal'}</button>
        {state.labResult && <p className="positive" role="status">Valid teaching form.</p>}
      </>}
    </section>
  </Frame>;
}
