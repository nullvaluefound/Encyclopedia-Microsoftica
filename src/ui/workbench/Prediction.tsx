import {guideLines} from '../../application/code-guide.ts';
import {TrialScene} from './TrialScene';
import {useMemo,useRef,useState} from 'react';
import {checkPredictions,predictionQualifier,predictionSet,type Predictions} from '../../application/prediction.ts';
import {labPreset} from '../../application/workbench.ts';
import {atlasFor} from '../../domain/atlas.ts';
import type {Language} from '../../domain/simulation/recognizer.ts';
import {Dialog} from './Controls';
import {marked} from './Fragments';
import {Icon} from './Icon';
import {PresetPrompt} from './PresetPrompt';
import {dialogOpener,focusAfterOpen,focusNextFrame} from './focus';
import {useBench} from './session';
import '../styles/prediction.css';

function Round({id,leave}:{id:string;leave():void}){
  const {atlas,current,state,dispatch}=useBench();
  const path=atlasFor(atlas,id);
  const [language,translate]=useState<Language>(atlas.example(current.exampleId).language);
  const [input,pick]=useState('');
  const [answers,record]=useState<Predictions>(new Map());
  const [pending,ask]=useState(false);
  const question=useRef<HTMLHeadingElement>(null);
  const result=useRef<HTMLElement>(null);
  const listing=useRef<HTMLElement>(null);
  const set=useMemo(()=>predictionSet(path,language),[path,language]);
  if(!set)return <p role="alert">These inputs are unavailable. Return to the investigation for practice and sources.</p>;
  const item=set.cases.find(c=>c.value===input)??set.first;
  const guess=set.cases.find(c=>c.value===answers.get(item.value));
  const correct=guess===item;
  const progress=checkPredictions(set.cases,item,answers);
  const lab=path.chapter?.lab;
  const node=path.node(item.focus);
  const preset=labPreset(path,state,item.label,language);
  function focus(ref:HTMLElement|null){
    ref?.focus({preventScroll:true});
    ref?.scrollIntoView({block:ref===result.current?'nearest':'start'});
  }
  function retry(value:string,clear=false){
    const updated=new Map(clear?[]:answers);
    updated.delete(value);
    record(updated);pick(value);
    focusNextFrame(()=>focus(window.matchMedia('(width < 780px)').matches?listing.current:question.current));
  }
  function load(replace:boolean,keep=false){
    if(!preset)return;
    if(!keep&&preset.conflict&&!replace){ask(true);return;}
    leave();
    if(keep)dispatch({type:'topic',id,selectedId:path.labAnchor,pane:'simulation'});
    else dispatch({type:'lab-preset',id,label:preset.label,language,replace});
    focusAfterOpen('editor');
  }
  const {reading}=item;
  const {rows}=guideLines(reading.fragment,reading.input);
  const motion=!(state.discrete||state.reduced||state.study.preferences?.reduceMotion);
  return <div className="predict">
    <div className="predict-top">
      <div><small>{path.label} · {lab?.helper?'Teaching helper':'Teaching example'}</small>
        <h3>{path.call}</h3></div>
      <label>Language<select aria-label="Language for prediction" value={language}
        onChange={e=>translate(e.currentTarget.value as Language)}>
        {path.records.languageExamples.map(e=><option key={e.id} value={e.language}>{e.title}</option>)}
      </select></label>
      <label>Input<select aria-label="Input for prediction" value={item.value}
        onChange={e=>pick(e.currentTarget.value)}>
        {set.cases.map(c=><option key={c.value} value={c.value}>{c.label}</option>)}
      </select></label>
    </div>
    <div className="predict-progress">
      <div><b>{progress.done} of {progress.total} correct</b>
        <span aria-hidden="true">{set.cases.map(c=><i key={c.value} data-state={
          !answers.has(c.value)?'open':answers.get(c.value)===c.value?'met':'retry'}/>)}</span></div>
      <small>Unscored · Resets when closed</small>
    </div>
    <div className="predict-grid">
      <section ref={listing} aria-label="Sample code" tabIndex={-1} className="predict-sample">
        <div className="predict-code">
          <div><span><Icon name="code" size={16}/>{set.sample.title}</span><b>Simulation only · No code runs</b></div>
          <pre>{rows.map(row=><span key={row.line} className="guide-line" data-current={row.current}>
            <i aria-hidden="true">{row.line}</i><code>{marked(row.fragment)}</code>
          </span>)}</pre>
          <div className="predict-key"><b>Line {reading.input.range.line} · {reading.input.name}</b>
            <code>{reading.input.code}</code></div>
        </div>
        <h4>Setup</h4>
        <p>{lab?.assumption??'The first reader successfully opens an existing local file for reading. A second reader asks for read access and allows read sharing. Both requests must be compatible.'}</p>
      </section>
      <section aria-label="Prediction" className="predict-choices">
        <h4 ref={question} tabIndex={-1}>Which output matches “{item.label}”?</h4>
        <p>{lab?.task??'Predict whether a second reader can open the same file while the first handle stays open.'}</p>
        <fieldset aria-label="Possible outputs">
          {set.answers.map((choice,i)=>{
            const qualifier=predictionQualifier(path,choice);
            const match=choice===item;
            const selected=choice===guess;
            const state=guess?(match?'answer':selected?'miss':'other'):'ready';
            return <button type="button" key={choice.value} data-result={state} disabled={!!guess}
              onClick={()=>{
                record(new Map(answers).set(item.value,choice.value));
                focusNextFrame(()=>focus(result.current));
              }}>
              <span>{String.fromCharCode(65+i)}</span>
              <span>{qualifier&&<em>{qualifier} · </em>}<code>{choice.output}</code>
                {guess&&(match||selected)&&<b>{selected?match?'Your answer · Correct':'Your answer':'Simulated result'}</b>}</span>
              {guess&&(match||selected)&&<Icon name={match?'check':'close'} size={16}/>}
            </button>;
          })}
        </fieldset>
        {guess&&<section className="predict-result" ref={result} tabIndex={-1} aria-labelledby="prediction-feedback"
          aria-describedby="prediction-observed" data-correct={correct}>
          <h4 id="prediction-feedback">{correct?'Correct':'Compare the inputs'} · {item.label}</h4>
          <div id="prediction-observed"><code>{item.status} · {item.output}</code><p>{item.explanation}</p></div>
          {!correct&&<p>Your choice matches <b>{guess.label}</b>. {guess.explanation}</p>}
          <div className="actions">
            {progress.next?<button type="button" className="primary" onClick={()=>retry(progress.next?.value??item.value)}>
              {progress.review?'Retry missed input':'Next input'}<Icon name="next" size={15}/></button>:
              <button type="button" className="primary" onClick={()=>retry(set.first.value,true)}><Icon name="reset" size={15}/>New round</button>}
            {!correct&&progress.next!==item&&<button type="button" onClick={()=>retry(item.value)}>Try again</button>}
          </div>
          <div className="actions">
            {preset&&<button type="button" onClick={dialogOpener(()=>load(false))}><Icon name="code" size={15}/>Open in editor</button>}
            <button type="button" onClick={()=>{
              leave();dispatch({type:'topic',id,selectedId:node.id,pane:'context'});focusAfterOpen('context');
            }}><Icon name="layers" size={15}/>Inspect {node.shortTitle}</button>
          </div>
        </section>}
      </section>
      {guess&&<section key={item.value+language} aria-label="Result diagram" className="predict-diagram" data-motion={motion}>
        <h4>Simulated result · {item.label}</h4>
        <div className="trial-figure"><TrialScene phase={3} trial={item} lab={lab}/></div>
      </section>}
    </div>
    {pending&&preset&&<PresetPrompt path={path} target={preset} cancel={()=>ask(false)}
      keep={()=>load(false,true)} replace={()=>load(true)}/>}
  </div>;
}

export function Prediction({id,leave}:{id:string;leave():void}){
  const [opened,open]=useState(false);
  return <>
    <button type="button" aria-haspopup="dialog" className="predict-open"
      onClick={dialogOpener(()=>open(true))}>
      <Icon name="code" size={15}/>Predict the output
    </button>
    {opened&&<Dialog title="Predict the output" close={()=>open(false)}>
      <Round key={id} id={id} leave={leave}/>
    </Dialog>}
  </>;
}
