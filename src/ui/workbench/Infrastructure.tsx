import {ActivityLink} from './ActivityLink';
import {useEffect,useLayoutEffect,useRef,useState} from 'react';
import {labPreset} from '../../application/workbench.ts';
import {atlasFor,type Atlas,type Component} from '../../domain/atlas.ts';
import {labLanguages,type OfficeScenario,type OfficeStep} from '../../domain/content/catalog-schema.ts';
import {firstStop,office,officeState,selectStation,type OfficePosition} from '../../domain/office.ts';
import {simulateLab} from '../../domain/simulation/engine.ts';
import type {Language} from '../../domain/simulation/recognizer.ts';
import {Artifacts} from './Dossier';
import {Reference} from './ExperimentControls';
import {Icon} from './Icon';
import {OfficeFloor} from './OfficeFloor';
import {PresetPrompt} from './PresetPrompt';
import {dialogOpener,type WorkbenchTarget} from './focus';
import {useBench} from './session';
import '../styles/infrastructure.css';

type Props={
  position:OfficePosition|undefined;move(to:OfficePosition):void;close(target:WorkbenchTarget):void;system():void;
};
type View='map'|'component'|'article'|'api'|'editor'|'lesson'|'context';
const languageNames={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};

function OfficeCode({atlas,step,language,select,launch,close}:{
  atlas:Atlas;step:OfficeStep;language:Language;select(value:Language):void;launch(view:View):void;close(target:WorkbenchTarget):void;
}){
  const {state,dispatch}=useBench();
  const [pending,ask]=useState(false);
  const target=labPreset(atlas,state,step.preset,language);
  if(!atlas.chapter||!target)throw Error('No related example');
  const {lab}=atlas.chapter;
  const run=simulateLab(lab,language,target.text,atlas.model);
  const option=run.ok?run.value.outcome:undefined;
  if(!option)throw Error('Missing preview');
  function load(replace=false){
    if(!target)return;
    if(!replace&&target.conflict){ask(true);return;}
    close('editor');
    dispatch({type:'lab-preset',id:atlas.workflow.id,label:target.label,language,replace});
  }
  return <section className="o-snippet" aria-label="Related code">
    <div>
      <b>{lab.helper?'Teaching helper':'Related code'}</b>
      <select value={language} aria-label="Example language" onChange={e=>select(e.target.value as Language)}>
        {labLanguages.map(lang=><option value={lang} key={lang}>{languageNames[lang]}</option>)}
      </select>
    </div>
    <button type="button" className="text-link o-api" title="Read the reference" onClick={()=>launch('api')}>
      <Icon name="code" size={16}/><code>{atlas.call}</code><Icon name="next" size={15}/>
    </button>
    <p>{lab.task}</p>
    <pre>{target.text}</pre>
    <small>Simulation · {target.label}</small>
    <strong>{option.output}</strong>
    <details>
      <summary>How the example works</summary>
      <p>{option.explanation}</p><p>{lab.assumption}</p>
      <div className="o-refs">{lab.sources.map(source=><Reference key={source} id={source}/>)}</div>
    </details>
    <button type="button" className="primary" aria-haspopup={target.conflict?'dialog':undefined}
      onClick={dialogOpener(()=>load())}><Icon name="lab" size={16}/>Open in editor</button>
    {pending&&<PresetPrompt path={atlas} target={target} cancel={()=>ask(false)}
      keep={()=>launch('editor')} replace={()=>load(true)}/>}
  </section>;
}

function Explanation({step,atlas,node,launch,stop}:{
  step:OfficeStep;atlas:Atlas;node:Component;launch(view:View):void;stop():void;
}){
  return <section className="o-inspect">
    <div className="o-node">
      <small>{atlas.label}</small>
      <button type="button" className="text-link" title="Open component entry" onClick={()=>launch('component')}>
        <span>{node.title}</span><Icon name="next" size={16}/>
      </button>
      <p>{node.responsibility}</p>
    </div>
    <div className="o-go">
      <button type="button" onClick={()=>launch('map')}><Icon name="layers" size={15}/>Map</button>
      <button type="button" onClick={()=>launch('article')}><Icon name="book" size={15}/>Article</button>
      <button type="button" onClick={()=>launch('lesson')}><Icon name="route" size={15}/>Lesson</button>
    </div>
    <details>
      <summary>Step references · {step.sources.length}</summary>
      <div className="o-refs">{step.sources.map(k=><Reference id={k} key={k}/>)}
        <button type="button" className="text-link" onClick={()=>launch('context')}>Component sources<Icon name="next" size={16}/></button>
      </div>
    </details>
    <Artifacts key={node.id} id={node.id} pause={stop}/>
  </section>;
}

function CompareCases({scenario,at,move}:{scenario:OfficeScenario;at:OfficePosition;move(target:OfficePosition):void}){
  return <section className="o-comparison" aria-label="Compare cases">
    {scenario.variants.map((variant,v)=><section className="o-case" key={variant.label}>
      <h4>{variant.label}</h4>
      <p>{variant.answer}</p>
      <ol>
        {variant.steps.map((step,i)=><li key={step.heading}>
          <button type="button" onClick={()=>move({id:at.id,variant:v===1?1:0,index:i})}
            aria-current={at.variant===v&&at.index===i?'step':undefined}>
            <b>{i+1}</b><span><small>{office[step.host].role}</small>{step.heading}</span>
          </button>
        </li>)}
      </ol>
    </section>)}
    <div><b>What changes?</b><p>{scenario.contrast}</p></div>
  </section>;
}

export default function Infrastructure({position,move,close,system}:Props){
  const {atlas,current,state,dispatch,env}=useBench();
  const scenarios=atlas.directory.catalog?.infrastructure??[];
  const {path,scenario,step,at}=officeState(scenarios,position);
  const {id,index,variant}=at;
  const part=atlasFor(atlas,'workflow.'+step.topic);
  const node=part.node('component.'+step.component);
  const [language,select]=useState<Language>(atlas.example(current.exampleId).language);
  const [playing,play]=useState(false);
  const [speed,setSpeed]=useState(1);
  const [comparing,compare]=useState(false);
  const [code,showCode]=useState(false);
  const [hints,hint]=useState(false);
  const final=index===path.steps.length-1;
  const manual=!!(state.reduced||state.discrete||state.study.preferences?.reduceMotion);
  const running=playing&&!manual&&!final&&!comparing;
  const main=useRef<HTMLDivElement>(null);
  const pane=useRef<HTMLDivElement>(null);
  const stepper=useRef<HTMLFieldSetElement>(null);
  const live=useRef(move);
  const cue=useRef(false);
  const location=office[step.host];
  const focusKey=id+'-'+variant+'-'+index;
  useLayoutEffect(()=>{live.current=move;},[move]);
  useEffect(()=>{
    function hide(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(()=>{
    if(!running||document.hidden){if(playing)play(false);return;}
    return env.later(()=>live.current({id,index:index+1,variant}),8000/speed);
  },[id,index,variant,speed,env,playing,running]);
  const scrollKey=focusKey+(code?'-code':'');
  const previous=useRef(scrollKey);
  useLayoutEffect(()=>{
    if(previous.current!==scrollKey&&pane.current)pane.current.scrollTop=0;
    previous.current=scrollKey;
    if(cue.current){
      cue.current=false;
      stepper.current?.focus({preventScroll:true});
      stepper.current?.scrollIntoView({block:'nearest'});
    }
  });
  function stop(){play(false);}
  function choose(next:OfficePosition){stop();move(next);}
  function seek(n:number){
    if(n>=0&&n<path.steps.length)choose({...at,index:n});
  }
  function jump(to:HTMLElement|null){
    if(!to)return;
    stop();
    to.focus({preventScroll:true});
    to.scrollIntoView({block:'start'});
  }
  function launch(view:View){
    close(view);
    if(view==='lesson'){
      dispatch({type:'lesson',id:part.entry.id});
      return;
    }
    dispatch({type:'topic',id:part.workflow.id,selectedId:view==='api'||view==='editor'?part.labAnchor:node.id,
      pane:view==='editor'?'simulation':view==='context'?'context':'architecture',
      route:view==='api'||view==='component'||view==='article'?view:'explore',tab:view==='context'?'Sources':'Overview'});
  }
  function toggle(){
    if(manual)return;
    if(final)move({...at,index:0});
    play(!running);
  }
  function selectCase(target:OfficePosition){
    cue.current=true;
    compare(false);choose(target);
  }
  const key=focusKey;
  const action=running?'Pause':final?'Replay':'Play';
  const prior=path.steps[index-1]?.host;
  return <div className="office" ref={main} data-manual={manual}>
      <ActivityLink to={{type:'office',id,variant,component:step.component}} pause={stop}/>
    <div className="o-topbar">
      <button type="button" className="o-return" aria-label="Back to system view" onClick={system}>
        <Icon name="back" size={16}/>System
      </button>
      <select aria-label="Office scenario" value={id} onChange={e=>choose(firstStop(e.target.value))} onFocus={stop}>
        {scenarios.map((entry,i)=><option value={entry.id} key={entry.id}>{i+1}. {entry.title}</option>)}
      </select>
      <button type="button" aria-expanded={hints} onClick={()=>{stop();hint(!hints);}} title="About this diagram" aria-label="About this diagram">
        <Icon name="info"/>
      </button>
    </div>
    {hints&&<div className="o-help">
      <p>Explore a fictional office. Select a machine to visit a step. Select it again to cycle through its stops.
        A machine outside the current path opens a related case. Arrows follow the explanation. They do not represent individual packets.</p>
      <p>Use the arrow keys to move between machines, then Enter to select one. Compare lists both paths.
        Steps pause when the tab is hidden. These lessons never contact a machine or change a setting.</p>
    </div>}
    <div className="o-question">
      <h3>{scenario.question}</h3>
      <fieldset aria-label="Choose a case">
        {scenario.variants.map((v,i)=><button type="button" key={v.label} aria-pressed={!comparing&&i===variant}
          onClick={()=>{compare(false);choose({id,variant:i===0?0:1,index:0});}}>{v.label}</button>)}
        <button type="button" className="o-compare" aria-pressed={comparing} onClick={()=>{stop();compare(!comparing);}}>
          <Icon name="swap" size={16}/>Compare
        </button>
      </fieldset>
    </div>
    <div className="o-layout">
      <div className="o-stage" data-both={comparing}>
        {comparing?<CompareCases scenario={scenario} at={at} move={selectCase}/>:<>
          <div className="o-strip">
            <strong>{prior&&prior!==step.host?<>{office[prior].name}<Icon name="arrow" size={16}/></>:<Icon name="network" size={16}/>}
              {location.name} · {location.role}</strong>
            <small>Illustrative path</small>
            <button type="button" className="text-link o-skip" onClick={()=>jump(pane.current)}>Step details<Icon name="down" size={15}/></button>
          </div>
          <OfficeFloor steps={path.steps} at={index} choose={machine=>choose(selectStation(scenarios,at,machine))} manual={manual}/>
          <div className="o-panel">
            <fieldset ref={stepper} tabIndex={-1} aria-label="Office playback" onKeyDown={e=>{
              if(e.target instanceof HTMLSelectElement||e.altKey||e.ctrlKey||e.metaKey)return;
              if(e.key==='ArrowRight'){e.preventDefault();seek(index+1);}
              if(e.key==='ArrowLeft'){e.preventDefault();seek(index-1);}
            }}>
              <button type="button" aria-disabled={index===0} title="Restart case" aria-label="Restart case" onClick={()=>seek(0)}>
                <Icon name="reset" size={16}/></button>
              <button type="button" aria-disabled={index===0} title="Previous step" aria-label="Previous step" onClick={()=>seek(index-1)}>
                <Icon name="back" size={16}/></button>
              <button type="button" className="primary" onClick={()=>seek(final?0:index+1)}>
                <Icon name={final?'turn':'step'} size={16}/>{final?'Rewind':'Step'}
              </button>
              {!manual&&<>
                <button type="button" onClick={toggle}><Icon name={running?'pause':'play'} size={16}/>{action}</button>
                <select aria-label="Office playback speed" value={speed} onChange={e=>setSpeed(Number(e.target.value))}>
                  {[0.5,1,1.5,2].map(x=><option value={x} key={x}>{x}×</option>)}
                </select>
              </>}
              {manual&&<small>Manual</small>}
            </fieldset>
            <nav aria-label="Office steps">
              {path.steps.map((row,i)=><button type="button" key={row.heading} aria-label={'Step '+(i+1)+' · '+row.heading}
                title={row.heading} aria-current={i===index?'step':undefined} data-complete={i<index}
                onClick={()=>seek(i)}>{i+1}</button>)}
            </nav>
          </div>
        </>}
        <div className="o-setup"><b>Fictional office</b> · {scenario.premise}</div>
      </div>
      <div className="o-details" ref={pane} tabIndex={-1} onFocusCapture={stop} onPointerDownCapture={stop}>
        <div role="status" aria-atomic="true" className="o-read" data-zone={location.zone}>
          <small>{path.label} · Step {index+1} of {path.steps.length}</small>
          <h4>{step.heading}</h4>
          <p>{step.body}</p>
          {final&&<b>{path.answer}</b>}
        </div>
        <details className="o-context"><summary>Fictional office · Setup</summary><p>{scenario.premise}</p></details>
        <fieldset className="o-mode" aria-label="Inspect the current step">
          <button type="button" aria-pressed={!code} onClick={()=>showCode(false)}><Icon name="layers" size={16}/>Component</button>
          <button type="button" aria-pressed={code} onClick={()=>showCode(true)}><Icon name="code" size={16}/>Related code</button>
        </fieldset>
        {code?<OfficeCode key={key} atlas={part} step={step} language={language} select={select} launch={launch} close={close}/>:
          <Explanation key={key} atlas={part} node={node} step={step} launch={launch} stop={stop}/>}
        <button type="button" className="text-link o-up" onClick={()=>{
          jump(main.current?.querySelector<HTMLSelectElement>('.o-topbar select')??null);
          main.current?.closest('dialog')?.scrollTo(0,0);
        }}>Back to cases<Icon name="up" size={16}/></button>
      </div>
    </div>
  </div>;
}
