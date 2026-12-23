import { ListingButton } from './ListingButton';
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { guideLines, highlightArgument, readGuide, type GuideField, type GuideReading } from '../../application/code-guide.ts';
import { Arguments } from './Arguments';
import { fileGuide } from '../../domain/content/file-open.ts';
import { withInput, withSharing, type Range } from '../../domain/simulation/recognizer.ts';
import { Dialog } from './Controls';
import { marked } from './Fragments';
import { syntaxCues, syntaxFragment, type SyntaxCue } from '../../application/syntax-guide.ts';
import { dialogOpener, focusAfterOpen, focusNextFrame } from './focus';
import { inspectExpression, type Inspection } from '../../application/inspect-expression.ts';
import type { CodeProbe } from '../../application/ports.ts';
import { ExpressionNote, type Note } from './ExpressionNote';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { ProgressSave } from './ProgressSave';
import { useBench } from './session';

type Locate=(point:Range)=>void;
const stops=['Input','Call','Result','Practice'] as const;
type Stop=typeof stops[number];
type GuideProps={reading:GuideReading;close():void;locate:Locate;initial:Stop;inspection?:Inspection|undefined};

// Consume a practice request after the destination editor has mounted.
export const PracticeTarget=createContext<{id:string;choose(id:string):void}>({id:'',choose:()=>{}});

export function GuidedListing({reading,field,edit,argument,cue}:{reading:GuideReading;field:GuideField;edit?(field:GuideField):void;argument:number;cue:SyntaxCue|undefined}){
  const fragment=cue?syntaxFragment(reading.fragment,cue):highlightArgument(reading,argument).fragment;
  const {before,after,rows}=guideLines(fragment,field);
  const listing=useRef<HTMLElement>(null);
  useLayoutEffect(()=>{
    const container=listing.current;
    const line=container?.querySelector<HTMLElement>('[data-line="'+field.range.line+'"]');
    const active=(cue?.range.start!==undefined&&line?.querySelector<HTMLElement>('[data-mark=syntax]'))||
      (argument>=0&&line?.querySelector<HTMLElement>('[data-mark=argument]'))||
      (!edit && line?.querySelector<HTMLElement>('[data-mark=argument],[data-mark=input],[data-mark=call]'))||line;
    if(!container||!line||!active)return;
    const reveal=()=>{
      const offset=active.getBoundingClientRect().top-container.getBoundingClientRect().top;
      container.scrollTop+=offset-Math.max(0,(container.clientHeight-active.offsetHeight)/2);
    };
    reveal();
    const observer=new ResizeObserver(reveal);
    observer.observe(container);
    observer.observe(line);
    return ()=>observer.disconnect();
  },[field.range.line,argument,cue?.range.start,edit]);
  return <section className="guide-listing" aria-label="Current code">
    <div className="bar">
      <b>{reading.fragment.example.title}</b>
      {edit?<button type="button" className="text-link" onClick={()=>edit(field)}>
        <Icon name="code" size={16}/>Edit line {field.range.line}
      </button>:<small>Line {field.range.line} · Col {field.range.column}</small>}
    </div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: the numbered example can scroll when zoomed */}
    <section className="guide-excerpt" tabIndex={0} ref={listing} aria-label={'Code excerpt · selected line '+field.range.line}>
      {before>0&&<small>{before} earlier lines</small>}
      {rows.map(item=><span key={item.line} className="guide-line" data-line={item.line} data-current={item.current}>
        <i aria-hidden="true">{item.line}</i><code>{marked(item.fragment)}</code>
      </span>)}
      {after>0&&<small>{after} later lines</small>}
    </section>
    <div className="guide-keys">{!edit?<span>
      <mark data-mark={argument>=0?'argument':field===reading.call?'call':'input'}>{argument>=0?'Argument '+(argument+1):field===reading.call?'Call':'Input'}</mark>
      {field.name}
    </span>:<>{cue?<span><mark data-mark="syntax">Syntax</mark> {cue.name}</span>:
      fragment===reading.fragment?<span><mark data-mark="input">Input</mark> Can change</span>:
      <span><mark data-mark="argument">Argument {argument+1}</mark> Selected</span>}
      <span><mark data-mark="call">Call</mark> Operation</span></>}</div>
  </section>;
}

function Practice({reading}:{reading:GuideReading}){
  const {atlas,dispatch,state}=useBench();
  const task=atlas.directory.catalog?.practice[atlas.workflow.id.slice('workflow.'.length)];
  const [entry,write]=useState<string|null>(null);
  const [checked,check]=useState<number|null>(null);
  const [worked,reveal]=useState(false);
  const [hint,help]=useState(false);
  const id=useId();
  const lab=atlas.chapter?.lab;
  const calc=lab?.calculation;
  const current=reading.argument;
  const choices=lab?.options??[{value:'read',label:'Share read'},{value:'none',label:'Exclusive'}];
  const language=reading.fragment.example.language;
  const outcome=state.labResult?.outcome;
  const file=state.simulation?.outcome;
  const done=!!state.study.practice?.[atlas.workflow.id];
  const response=checked===state.revision&&entry===null&&(outcome||file);
  const factor=calc&&'factor'in calc?calc.factor:undefined;
  const initial=factor?String(factor.initial):undefined;
  const needsReference=!!factor && reading.secondary?.code!==initial;
  const success=!needsReference&&task?.answer===current;
  if(!task)return null;
  const feedback=outcome?outcome.status+' · '+outcome.output:file?'Opened · Second reader '+file.compatibleReader:'';
  const describe=outcome?.explanation??fileGuide.result;
  function change(value:string){
    check(null);
    if(value===current){write(null);return;}
    const text=lab?withInput(lab,language,state.draft,value):
      value==='none'||value==='read'?withSharing(language,state.draft,value):undefined;
    if(!text){write(value);return;}
    write(null);
    dispatch({type:'edit',text});
  }
  const invalid=entry!==null;
  return <>
    <div className="bar"><h3>Practice goal</h3>{done&&<span className="goal-credit"><Icon name="check" size={15}/>Goal met</span>}</div>
    <p id={id}>{task.goal}</p>
    {factor&&initial&&<div className="practice-factor">
      <span>For this goal · {factor.name} = {initial}</span>
      {needsReference&&<button type="button" onClick={()=>{check(null);dispatch({type:'factor',value:initial});}}>
        Restore {factor.name} · {initial}
      </button>}
    </div>}
    <form className="practice-input" onSubmit={event=>{
      event.preventDefault();
      if(invalid||needsReference)return;
      check(state.revision);
      dispatch({type:'practice'});
    }}>
      <label htmlFor={id+'-control'}>{reading.input.name}{calc?' · '+calc.min+' to '+calc.max:''}
        {calc?<input id={id+'-control'} type="text" inputMode="numeric" autoComplete="off" value={entry??current}
          onChange={event=>change(event.target.value)} aria-invalid={invalid} aria-describedby={id} maxLength={8}/>
        :<select id={id+'-control'} value={current} onChange={event=>change(event.target.value)} aria-describedby={id}>
          {choices.map(option=><option key={option.value} value={option.value}>
            {option.label}{lab && option.value!==option.label?' · '+option.value:''}
          </option>)}
        </select>}
      </label>
      <button type="submit" className="primary" disabled={invalid||needsReference}><Icon name="play" size={16}/>Simulate and check</button>
    </form>
    {invalid?<div className="bar" role="alert">
      <small className="warning">{calc?'Enter a whole number in range without leading zeroes.':'This change exceeds the draft limit.'} The editor still has {current}.</small>
      <button type="button" onClick={()=>write(null)}>Restore value</button>
    </div>:<small>Changes update your editor. Only a completed goal is saved.</small>}
    <div role="status" aria-atomic="true">
      {response&&<div className="practice-check" data-success={success}>
        <b>{success?'Goal reached':'Try a different input'}</b>
        <Outcome status={outcome?.status??'opened-existing'}><code>{feedback}</code></Outcome><p>{success?task.why:describe}</p>
        {success&&<ProgressSave/>}
      </div>}
    </div>
    <div className="actions">
      <button type="button" className="text-link" aria-expanded={hint} onClick={()=>help(!hint)}>{hint?'Hide hint':'Show hint'}</button>
      <button type="button" className="text-link" aria-expanded={worked} onClick={()=>reveal(!worked)}>{worked?'Hide solution':'Worked solution'}</button>
    </div>
    {hint&&<p className="guide-aside">{task.hint}</p>}
    {worked&&<p className="guide-aside"><b>{reading.input.name} · <code>{task.answer}</code></b><br/>{task.why}</p>}
  </>;
}

function Guide({reading,close,locate,initial,inspection}:GuideProps){
  const {atlas,state,dispatch,current}=useBench();
  const [step,choose]=useState<Stop>(initial);
  const [other,switchField]=useState(inspection?.secondary??false);
  const [part,point]=useState(inspection?.part??-1);
  const [syntax,explain]=useState(inspection?.syntax??-1);
  const cues=syntaxCues(reading.fragment);
  const cue=step==='Input'?cues[syntax]:undefined;
  const argument=step==='Call'?part:-1;
  const index=stops.indexOf(step);
  const section=useRef<HTMLDivElement>(null);
  const previous=useRef(step);
  const event=atlas.events[reading.anchor];
  const lab=atlas.chapter?.lab;
  const guide=lab?.guide??fileGuide;
  const field=cue??(step==='Input' && other&&reading.secondary?reading.secondary:step==='Call'||step==='Result'?
    highlightArgument(reading,argument).field:reading.input);
  const outcome=state.labResult?.outcome;
  const file=state.simulation?.outcome;
  const sample=reading.fragment.example;
  useEffect(()=>{
    if(previous.current===step)return;
    previous.current=step;
    const root=section.current?.closest('dialog');
    if(root)root.scrollTop=0;
    section.current?.querySelector<HTMLButtonElement>('[aria-current=step]')?.focus({preventScroll:true});
  },[step]);
  function edit(item:GuideField){
    close();
    locate({...item.range});
  }
  function select(id:string,sources=false){
    close();
    dispatch({type:'select',id,sources});
    focusAfterOpen('context');
  }
  function map(){
    close();
    dispatch({type:'step',index:reading.anchor});
    dispatch({type:'view',projection:current.projection});
    focusAfterOpen('map');
  }
  function trace(){
    close();
    dispatch({type:'step',index:reading.anchor,reveal:true});
    focusNextFrame(()=>document.querySelector<HTMLElement>('.pad-heading [data-action=trace]')?.focus());
  }
  const result=outcome?outcome.status+' · '+outcome.output:file?'Opened · Second reader '+file.compatibleReader:'';
  const next=stops[index+1];
  const prior=stops[index-1];
  return <div className="guide" ref={section}>
    <div className="guide-head">
      <div><small>{atlas.label} · {lab?.helper?'Teaching helper':'Teaching example'}</small>
        <h3>{atlas.call}</h3></div>
      <span><Icon name="lab" size={16}/>Simulation only · No code runs</span>
    </div>
    <nav aria-label="Code guide steps" className="guide-steps">
      {stops.map((name,i)=><button key={name} type="button" aria-current={step===name?'step':undefined}
        onClick={()=>choose(name)}><i aria-hidden="true">{i+1}</i>{name}</button>)}
    </nav>
    <div className="guide-columns">
      <GuidedListing reading={reading} field={field} edit={edit} argument={argument} cue={cue}/>
      <section key={step} className="guide-lesson" aria-label={step}>
        {step==='Input'&&<>
          <h3>Find the editable input</h3>
          <p>{guide.input}</p>
          <div className="guide-fields">
            {[reading.input,reading.secondary].map((f,i)=>f&&<button type="button" key={f.name}
              aria-pressed={field===f} onClick={()=>{explain(-1);if(reading.secondary)switchField(!!i);else edit(f);}}>
              <span>{f.name} · Line {f.range.line}</span><code>{f.code}</code>
            </button>)}
          </div>
          {!!cues.length&&<fieldset className="syntax-guide">
            <legend>Read the {sample.title} syntax</legend>
            <div className="actions">
              {cues.map((item,i)=><button key={item.name} aria-pressed={cue===item} type="button" title={item.name}
                onClick={()=>explain(cue===item?-1:i)} aria-label={'Explain '+item.code}>
                <code>{item.code}</code>
              </button>)}
            </div>
            <div className="guide-aside" role="status">
              {cue?<><b>{cue.name} · Line {cue.range.line}</b><p>{cue.note}</p></>:
                <>Choose a term to find it in this snippet and see how it works.</>}
            </div>
          </fieldset>}
        </>}
        {step==='Call'&&event&&<>
          <h3>Locate the operation</h3>
          <p>Line {reading.call.range.line} · <code>{reading.call.code}</code>{reading.call.code!==atlas.call?' maps to '+atlas.call:''}</p>
          <Arguments reading={reading} index={part} choose={point}/>
          <p>{lab?.assumption??sample.subset}</p>
          <div className="guide-anchor" data-layer={atlas.node(event.componentId).layer}>
            <small>Trace step {reading.anchor+1} of {atlas.events.length}</small>
            <button type="button" className="text-link" onClick={()=>select(event.componentId)}>
              {atlas.node(event.componentId).title}<Icon name="next" size={15}/></button>
            <p>{event.summary}</p>
            <div className="actions">
              <button type="button" onClick={trace}><Icon name="trace" size={16}/>Trace this call</button>
              <button type="button" onClick={map}><Icon name="diagram" size={16}/>Show on map</button>
              <ListingButton language={sample.language} before={close}/>
            </div>
          </div>
        </>}
        {step==='Result'&&<>
          <h3>Interpret the result</h3><p>{guide.result}</p>
          <button type="button" className="primary" onClick={()=>dispatch({type:'simulate',validateOnly:false})}>
            <Icon name="play" size={16}/>{result?'Simulate again':'Simulate this draft'}
          </button>
          <div role="status">
            {result&&<div className="practice-check" data-outcome="true">
              <b>Simulated result</b><Outcome status={outcome?.status??'opened-existing'}><code>{result}</code></Outcome>
              <p>{outcome?.explanation??'The example opens an existing local file for reading.'}</p>
              <button type="button" className="text-link" onClick={()=>select(outcome?'component.'+outcome.focus:atlas.explain('result').claimId)}>
                Inspect result<Icon name="next" size={15}/>
              </button>
            </div>}
          </div>
        </>}
        {step==='Practice'&&<Practice reading={reading}/>}
      </section>
    </div>
    <div className="guide-bottom">
      <button type="button" className="text-link" onClick={()=>select(sample.id,true)}>
        <Icon name="book" size={16}/>Example evidence</button>
      <div className="actions">
        {prior&&<button type="button" onClick={()=>choose(prior)}><Icon name="back" size={15}/>Back</button>}
        {next?<button type="button" className="primary" onClick={()=>choose(next)}>Next · {next}<Icon name="next" size={15}/></button>
          :<button type="button" onClick={()=>edit(reading.input)}>Return to editor<Icon name="next" size={15}/></button>}
      </div>
    </div>
  </div>;
}

type Launch={step:Stop;inspection?:Inspection|undefined;editor?:boolean};
export function useCodeGuide(locate:Locate){
  const {atlas,state,current,dispatch,env}=useBench();
  const [open,show]=useState<Launch>();
  const [note,display]=useState<Note>();
  const launcher=useRef<HTMLButtonElement>(null);
  const pending=useRef<(()=>void)|undefined>(undefined);
  const pinned=useRef(false);
  const request=useContext(PracticeTarget);
  const host=launcher.current?.closest('.shell');
  const key=current.exampleId+'/'+state.revision;
  const enabled=!!atlas.directory.catalog;
  const allowHover=enabled&&!open&&!state.playing&&state.study.preferences?.labels!==false&&!state.study.preferences?.plainEditor;
  const stop=useCallback(()=>{
    pending.current?.();
    pending.current=undefined;
    pinned.current=false;
    display(undefined);
  },[]);
  useEffect(()=>{
    if(request.id!==atlas.workflow.id||!launcher.current)return;
    launcher.current.focus({preventScroll:true});
    show({step:'Practice'});
    request.choose('');
  },[request,atlas.workflow.id]);
  useEffect(()=>()=>{
    pending.current?.();
    pending.current=undefined;
  },[]);
  useEffect(()=>{
    if(!allowHover||note&&note.key!==key)stop();
  },[allowHover,note,key,stop]);
  useEffect(()=>{
    if(!note)return;
    function cancel(event:KeyboardEvent){
      if(event.key==='Escape'){
        event.preventDefault();
        event.stopPropagation();
      }
      stop();
    }
    document.addEventListener('keydown',cancel,true);
    return ()=>document.removeEventListener('keydown',cancel,true);
  },[note,stop]);
  function hold(active:boolean){
    pinned.current=active;
    pending.current?.();
    pending.current=active||!note?undefined:env.later(stop,170);
  }
  function launch(inspection?:Inspection){
    stop();
    dispatch({type:'pause'});
    show({step:inspection?.step??'Input',inspection,editor:true});
  }
  function probe(point?:CodeProbe){
    if(!enabled||open)return;
    if(!point){
      if(!pinned.current)hold(false);
      return;
    }
    const {box,offset}=point;
    const read=()=>readGuide(atlas,atlas.example(current.exampleId),state.draft);
    if(!box){
      const reading=read();
      launch(reading&&inspectExpression(atlas,reading,offset,true));
      return;
    }
    if(!allowHover||pinned.current)return;
    pending.current?.();
    if(note&&note.item.range.start<=offset&&offset<note.item.range.end&&box.y===note.box.y)return;
    if(note)display(undefined);
    pending.current=env.later(()=>{
      pending.current=undefined;
      if(document.querySelector('dialog[open]')||pinned.current||!launcher.current?.isConnected||
        !document.elementFromPoint(box.x+box.width/2,box.y+box.height/2)?.closest('#example .editor'))return;
      const reading=read();
      const item=reading&&inspectExpression(atlas,reading,offset,false);
      if(reading&&item)display({item,anchor:reading.anchor,box,key});
    },540);
  }
  const reading=open&&readGuide(atlas,atlas.example(current.exampleId),state.draft);
  function close(){show(undefined);}
  function dismiss(){
    close();
    if(open?.editor)focusAfterOpen('editor');
  }
  const control=enabled?<>
    <button ref={launcher} type="button" className="guide-button" aria-label="Code guide" aria-haspopup="dialog"
      title="Code guide and practice goal · F2 explains the expression under the cursor" onClick={dialogOpener(()=>{
        stop();dispatch({type:'pause'});show({step:'Input'});
      })}>
      <Icon name="book" size={16}/><span>Guide</span>
    </button>
    {note&&allowHover&&note.key===key&&host&&<ExpressionNote note={note} host={host} hold={hold} explain={()=>launch(note.item)} close={stop}/>}
    {open&&host&&createPortal(<Dialog title="Code guide" close={dismiss}>
      {reading?<Guide reading={reading} close={close} locate={locate} initial={open.step} inspection={open.inspection}/>:<>
        <p role="alert">The guide needs a recognized example. Validate to locate the issue in your draft. Your text will stay in the editor.</p>
        <button className="primary" type="button" onClick={()=>{
          close();dispatch({type:'simulate',validateOnly:true});focusAfterOpen('editor');
        }}>Validate draft</button>
      </>}
    </Dialog>,host)}
  </>:null;
  return {probe,control};
}
