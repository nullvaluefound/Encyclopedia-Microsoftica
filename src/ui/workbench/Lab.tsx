import { ExperimentButton } from './ExperimentButton';
import { RecordedResult } from './ListingButton';
import { ResultButton } from './ResultButton';
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { replacementReason } from '../../application/workbench.ts';
import { inputPlan } from '../../application/input-edit.ts';
import type { EditorProps } from '../../application/ports.ts';
import { byteLimit, readLab, type Range } from '../../domain/simulation/recognizer.ts';
import { Confirm, EvidenceButton, Tabs } from './Controls';
import { EditorSlot, useEditorSlot } from './EditorSlot';
import { PlainEditor } from './Simulator';
import { Presets } from './VisualLab';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { RunHistoryButton } from './RunHistoryButton';
import { CompareButton } from './Compare';
import { useCodeGuide } from './CodeGuide';
import { ProgramButton } from './ProgramButton';
import { PanePosition } from './PanePosition';
import { useInputEditor } from './InputEditor';
import { AnimateResult } from './AnimateResult';
import { RangeButton } from './RangeButton';
import { StepButton, useStepTarget } from './StepButton';
import { BreakableName } from './BreakableName';
import { useBench } from './session';
import { useResultPane } from './useResultPane';

export function LabActions() {
  const {atlas,current,state,dispatch,active}=useBench();
  const [reset,confirm]=useState(false);
  const change=state.draft!==atlas.examples[current.exampleId];
  function restore() {
    dispatch({type:'language',id:current.exampleId,replace:true});
    confirm(false);
  }
  return <div className="actions lab-actions">
    <button type="button" className="primary" title="Simulate the edited example (Ctrl + Enter)" onClick={()=>dispatch({type:'simulate',validateOnly:false})}>
      <Icon name="play" size={14}/>Simulate
    </button>
    <button type="button" className="validate" onClick={()=>dispatch({type:'simulate',validateOnly:true})}><Icon name="check" size={15}/>Validate</button>
    {current.lower==='simulation'?<StepButton/>:
      <button type="button" className="step" title="Open the trace at the next step" onClick={()=>
        dispatch({type:'step',index:state.labResult?.outcome?(active+1)%atlas.events.length:0,reveal:true})}><Icon name="step" size={14}/>Step</button>}
    <button type="button" disabled={!change&&!state.labResult&&!state.diagnostic} aria-label="Reset example" title="Reset example"
      onClick={()=>change?confirm(true):restore()}><Icon name="reset" size={15}/><span>Reset</span></button>
    {reset && <Confirm title="Reset example" message="Replace the draft for this topic with its original example and clear the result?"
      cancel={()=>confirm(false)} accept={restore}/>}
  </div>;
}

function EditorStatus({cursor,title}:{cursor:string;title:string}){
  const [target,send]=useState<HTMLElement|null>(null);
  useLayoutEffect(()=>{
    const compact=window.matchMedia('(width >= 1199.5px) and (max-height:865px)');
    const relocate=()=>send(compact.matches?document.getElementById('editor-state'):null);
    relocate();
    compact.addEventListener('change',relocate);
    return ()=>compact.removeEventListener('change',relocate);
  },[]);
  const status=<div className="hint" id="editor-help">
    <span>Ln {cursor}</span><span>{title} · 16 KiB · F2 explains</span>
    <span className="model-notice">Simulation only · No code runs</span>
  </div>;
  return target?createPortal(status,target):status;
}

export function Lab() {
  const {atlas,current,state,dispatch}=useBench();
  const {draft,labResult,diagnostic}=state;
  const example=atlas.example(current.exampleId);
  const lab=atlas.chapter?.lab;
  const reading=useMemo(()=>lab&&readLab(lab,example.language,draft),[lab,example.language,draft]);
  const repair=useMemo(()=>lab&&diagnostic?inputPlan(lab,example.language,draft).fields[0]:undefined,
    [lab,diagnostic,example.language,draft]);
  const slot=useEditorSlot();
  const {plain}=slot;
  const [cursor,locate]=useState('1 · Col 1');
  const [jump,move]=useState<Range|null>(null);
  const [large,warn]=useState(false);
  const inputs=useInputEditor(move,()=>warn(false));
  const guide=useCodeGuide(move);
  const [question,ask]=useState<{id:string;reason:string}|null>(null);
  const prior = useRef(example.id);
  const output=useResultPane(large);
  useEffect(()=>{
    if(prior.current!==example.id) {
      prior.current=example.id;
      move(null);locate('1 · Col 1');warn(false);
    }
  },[example.id]);
  useStepTarget(move);
  if(!lab || !reading) return null;
  const status=labResult?.outcome;
  const languages=[...atlas.records.languageExamples].sort((a,b)=>Number(b.language==='python')-Number(a.language==='python'));
  const issue=diagnostic ? diagnostic.code+' · Line '+diagnostic.line+', column '+diagnostic.column+' · '+diagnostic.message+' '+diagnostic.action:'';
  const choose=(id:string,replace=false)=>{
    if(id===current.exampleId) return;
    const reason=replace?'':replacementReason(atlas,state,id);
    if(reason) {ask({id,reason});return;}
    ask(null);
    dispatch({type:'language',id,replace});
  };
  const props:EditorProps={
    text:draft,label:example.title+' simulation editor',language:example.language,probe:guide.probe,
    revision:state.revision,issue,issueRange:diagnostic??undefined,jump,highlight:reading.ok?reading.range:null,secondHighlight:reading.ok?reading.factor:undefined,
    change(value) {
      if(byteLimit(value)!==value.length){warn(true);return;}
      warn(false);move(null);dispatch({type:'edit',text:value});
    },
    locate(line,col){inputs.locate(line,col);locate(line+' · Col '+col);},
    rejectSize(){warn(true);},
  };
  const focus=status?atlas.node('component.'+status.focus):null;
  const anchor=atlas.events.findIndex(e=>e.componentId===atlas.labAnchor);
  const choice=reading.ok?{index:reading.index,value:reading.ir.argument}:null;
  const presets=<Presets choice={choice} prepare={()=>{warn(false);move(null);}}/>;
  const bounds=lab.calculation;
  const factor=bounds&&'factor'in bounds?bounds.factor:undefined;
  function inspectCall() {
    if(!reading?.ok||!lab||anchor<0)return;
    move({...reading.call});
    dispatch({type:'step',index:anchor});
    if(current.projection==='graph'&&window.matchMedia('(width >= 1199.5px)').matches)dispatch({type:'reveal',id:atlas.labAnchor});
  }
  return <div className="simulator chapter-lab">
    <div className="edit-column">
      <div className="editor-tabs">
        <Tabs label="Language" panel="example" values={languages.map(item=>item.title)} value={example.title}
          choose={title=>{const lang=languages.find(l=>l.title===title);if(lang)choose(lang.id);}}/>
        {inputs.control}
        {guide.control}
        <button type="button" className="swap-editor" title={plain?'Use syntax highlighting':'Use plain text'}
          aria-label={plain?'Enhanced editor':'Plain editor'} aria-pressed={plain}
          onClick={()=>{move(null);slot.toggle();}}><Icon name={plain?'code':'terminal'} size={15}/></button>
      </div>
      <div id="example" role="tabpanel" aria-label={example.title+' example'} onKeyDownCapture={inputs.shortcut}
        onKeyDown={e=>{if((e.ctrlKey || e.metaKey)&&!e.nativeEvent.isComposing&&e.key==='Enter'){e.preventDefault();dispatch({type:'simulate',validateOnly:false});}}}>
        <div className="write-area" key={example.id} onFocusCapture={slot.hold}>
          <EditorSlot slot={slot} options={props} Basic={PlainEditor}/>
        </div>
        <EditorStatus cursor={cursor} title={example.title}/>
      </div>
    </div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scroll region */}
    <section className="result lab-output" ref={output} aria-label="Simulation output and guidance" tabIndex={0}>
      <PanePosition/>
      <div className="result-title"><h3>Output</h3><button type="button" className={lab.helper || lab.call.length > 15 ? 'lab-call long-call' : 'lab-call'}
        aria-label={'Locate '+lab.call+' in code and trace'} title="Locate the call in the editor and map" disabled={!reading.ok}
        onClick={inspectCall}>{lab.helper?'Model · ':''}<BreakableName name={lab.call}/></button>
        <CompareButton/>
        <RunHistoryButton/>
        <button type="button" className="find-input" aria-label="Find editable value" title="Select the editable value in the code"
          disabled={!reading.ok} onClick={()=>{if(reading.ok)move({...reading.range});}}><Icon name="code" size={15}/></button></div>
      {large && <p role="alert">This change exceeded 16 KiB. The draft is unchanged.</p>}
      {diagnostic && <div className="box error" role="alert" id="diagnostic"><p>{issue}</p>
        <div className="actions">
          <button type="button" onClick={()=>move({...diagnostic})}>Focus issue</button>
          {repair && <button type="button" aria-haspopup="dialog" onClick={inputs.previewFix}>
            <Icon name="code" size={15}/>Preview fix
          </button>}
        </div></div>}
      {state.stale && <p className="warning">Earlier result is stale. Simulate again to refresh it.</p>}
      {labResult && !status && <p role="status" className="positive">Valid teaching form. Choose Simulate to see the outcome.</p>}
      {status && <div className="lab-result" role="status"><div className="bar"><span>{lab.parameter} <b>{labResult?.ir.argument}</b></span><AnimateResult/></div>
        <Outcome status={status.status}>{status.status} · {status.output}</Outcome>
        <p>{status.explanation}</p>
      </div>}
      {status&&<RecordedResult/>}
      {presets}
      {factor&&reading.ok&&reading.factor&&<button type="button" className="factor-edit"
        onClick={()=>{if(reading.factor)move({...reading.factor});}} aria-label={'Edit '+factor.name}>
        <Icon name="code" size={15}/>{factor.name} · <b>{reading.ir.factor}</b><small>{factor.min}–{factor.max}</small>
      </button>}
      {!diagnostic && !status && <div className="lab-task"><h4>{lab.title}</h4><p>{lab.task}</p></div>}
      {!reading.ok && !diagnostic && <p>Validate for the exact location and accepted values. Reset restores the original fragment.</p>}
      <div className="lab-jumps">
        <button type="button" className="open-model text-link" onClick={()=>dispatch({type:'model'})}>
          <Icon name="lab" size={15}/>{status?'Visualize result':bounds?<span>Try {bounds.min}–{bounds.max}<span className="lab-expand"> in the simulator</span></span>:'Predict in simulator'}<Icon name="next" size={14}/>
        </button>
        <ProgramButton current/>
        <ExperimentButton/>
      </div>
      {status && focus && <div className="actions lab-more">
        <RangeButton/>
        <ResultButton/>
        <button type="button" className="text-link" onClick={()=>dispatch({type:'select',id:focus.id})}>
          Inspect {focus.shortTitle}<Icon name="next" size={14}/>
        </button>
        <button type="button" className="text-link" onClick={()=>dispatch({type:'step',index:0,reveal:true})}>
          <Icon name="trace"/>Follow reference trace
        </button>
      </div>}
      <p className="assumptions">{lab.assumption}</p>
      <details><summary>How simulation works</summary>
        <p>Change the {lab.parameter} or choose a preset. {bounds?'Use decimal whole numbers from '+bounds.min+' to '+bounds.max+'.':'Accepted values are '+lab.options.map(o=>o.value).join(', ')+'.'}
          {factor&&<> You can also change the {factor.name} from {factor.min} to {factor.max}. The presets keep your second input.</>}
          {' '}Keep the rest of the fragment as shown.</p>
        <p>The model reads a fixed teaching fragment. Native bindings, setup and error handling may be omitted. {lab.helper?'This function is an original teaching helper. ':''}No code runs or reaches Windows.</p>
        <p>Tab leaves the editor. Ctrl or ⌘ Z undoes a change. Ctrl or ⌘ Enter simulates. Drafts last only in this tab.</p>
        {labResult && <pre data-ir>{JSON.stringify(labResult.ir,null,2)}</pre>}
        {status && <pre data-key>{status.key}</pre>}
      </details>
      <EvidenceButton id={example.id} label="Example evidence"/>
    </section>
    {question && <Confirm title="Replace edits" message={question.reason} cancel={()=>ask(null)} accept={()=>choose(question.id,true)}/>}
  </div>;
}
