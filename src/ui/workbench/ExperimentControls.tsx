import {useEffect,useState} from 'react';
import {simulateLab} from '../../domain/simulation/engine.ts';
import {labPreset,type ExperimentValues} from '../../application/workbench.ts';
import {atlasFor} from '../../domain/atlas.ts';
import {labLanguages} from '../../domain/content/catalog-schema.ts';
import type {Language} from '../../domain/simulation/recognizer.ts';
import {Icon} from './Icon';
import {focusAfterOpen} from './focus';
import {PresetPrompt} from './PresetPrompt';
import {useBench} from './session';

export type ExperimentProps={close():void;input:{topic:string;value:string;factor?:string|undefined}|null};
export type ExampleChoice={topic:string;label:string;reason:string;values?:ExperimentValues};
export type Setting={label:string;value:number;items:readonly (readonly [number,string])[];disabled?:boolean;set(n:number):void};
const languages={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};

export function Settings({values}:{values:Setting[]}){
  return <div className="exp-settings">
    {values.map(item=><label key={item.label}>{item.label}
      <select value={item.value} disabled={item.disabled} onChange={event=>item.set(Number(event.target.value))}>
        {item.items.map(([key,label])=><option key={key} value={key}>{label}</option>)}
      </select>
    </label>)}
  </div>;
}

export function usePlayback(count:number,initial=0){
  const {env,state}=useBench();
  const [index,set]=useState(initial);
  const [playing,play]=useState(false);
  const [speed,rate]=useState(1);
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const last=count-1;
  const at=Math.max(0,Math.min(last,index));
  function seek(n:number,end=last){
    play(false);set(Math.max(0,Math.min(n,end)));
  }
  useEffect(()=>{
    if(!playing)return;
    if(manual||at>=last||document.hidden){play(false);return;}
    return env.later(()=>set(at+1),2700/speed);
  },[env,manual,at,last,speed,playing]);
  useEffect(()=>{
    function visibility(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',visibility);
    return ()=>document.removeEventListener('visibilitychange',visibility);
  },[]);
  const controls=<div className="exp-controls">
    <button type="button" aria-label="First step" title="First step" disabled={!at} onClick={()=>seek(0)}><Icon name="reset" size={17}/></button>
    <button type="button" aria-label="Previous step" title="Previous step" disabled={!at} onClick={()=>seek(at-1)}><Icon name="back" size={17}/></button>
    <button type="button" className="primary" disabled={last<=0} onClick={()=>seek(at>=last?0:at+1)}>
      <Icon name={at>=last&&last>0?'turn':'step'} size={15}/>{at>=last&&last>0?'Rewind':'Step'}
    </button>
    {!manual&&<>
      <button type="button" disabled={last<=0} onClick={()=>{if(at>=last)set(0);play(!playing);}}>
        <Icon name={playing?'pause':'play'} size={15}/>{playing?'Pause':at>=last?'Replay':'Play'}
      </button>
      <select aria-label="Playback speed" value={speed} onChange={e=>rate(+e.target.value)}>
        {[.5,1,1.5,2].map(x=><option key={x} value={x}>{x}×</option>)}
      </select>
    </>}
    <button type="button" disabled={at>=last} onClick={()=>seek(last)}>End</button>
    {manual&&<small>Manual playback</small>}
  </div>;
  return {at,manual,controls,seek,pause:()=>play(false)};
}

export function Reference({id}:{id:string}){
  const {atlas}=useBench();
  const source=atlas.directory.index.get('source.atlas.'+id);
  return source?.kind==='source'?<a target="_blank" rel="noreferrer" href={source.url}>
    <Icon name="source" size={15}/>{source.title}<span className="sr"> (opens in a new tab)</span>
  </a>:null;
}

export function Inspect({topic,id,close}:{topic:string;id:string;close():void}){
  const {dispatch,atlas}=useBench();
  const key='component.'+id;
  const component=atlas.directory.index.get(key);
  return component?.kind==='component'&&<button type="button" className="text-link" onClick={()=>{
    close();
    dispatch({type:'topic',id:'workflow.'+topic,selectedId:key,pane:'context'});
    focusAfterOpen('context');
  }}><Icon name="layers" size={15}/>{component.title}</button>;
}

export function Example({choices,close,pause}:{choices:ExampleChoice[];close():void;pause():void}){
  const {current,atlas,state,dispatch}=useBench();
  const [key,pick]=useState(0);
  const choice=choices[key]??choices[0];
  const [language,translate]=useState<Language>(atlas.example(current.exampleId).language);
  const [pending,ask]=useState(false);
  if(!choice)return null;
  const entries=choices.map(item=>atlasFor(atlas,'workflow.'+item.topic));
  const path=atlasFor(atlas,'workflow.'+choice.topic);
  const preset=labPreset(path,state,choice.label,language,choice.values);
  if(!preset||!path.chapter)return null;
  const preview=simulateLab(path.chapter.lab,language,preset.text,path.model);
  if(!preview.ok||!preview.value.outcome)return null;
  function open(replace:boolean,keep=false){
    if(!preset)return;
    if(!keep&&preset.conflict&&!replace){ask(true);return;}
    close();
    if(keep)dispatch({type:'topic',id:path.workflow.id,selectedId:path.labAnchor,pane:'simulation'});
    else dispatch({type:'lab-preset',id:path.workflow.id,label:preset.label,language,replace,values:choice?.values});
    focusAfterOpen('editor');
  }
  return <section className="exp-example" aria-label="Related code">
    <div>
      <strong>Related code</strong>
      <select aria-label="Related example" value={choices.indexOf(choice)} onChange={e=>{pause();pick(+e.target.value);}}>
        {entries.map((row,i)=><option value={i} key={row.workflow.id}>
          {row.call}{entries.some(entry=>entry!==row&&entry.call===row.call)?' · '+row.label:''}
        </option>)}
      </select>
      <select aria-label="Example language" value={language} onChange={e=>{pause();translate(e.target.value as Language);}}>
        {labLanguages.map(key=><option key={key} value={key}>{languages[key]}</option>)}
      </select>
      <button type="button" className="text-link" onClick={e=>{e.currentTarget.focus();pause();open(false);}}>
        <Icon name="code" size={15}/>Open in editor
      </button>
    </div>
    <p>{choice.reason}</p>
    <pre>{preset.text}</pre>
    <small><b>Example result · {choice.label}</b> · {preview.value.outcome.output}</small>
    <details onToggle={e=>{if(e.currentTarget.open)pause();}}>
      <summary>Example assumptions and evidence</summary>
      <p>{path.chapter?.lab.assumption}</p>
      <div className="exp-links">{path.chapter?.lab.sources.map(id=><Reference key={id} id={id}/>)}</div>
    </details>
    {pending&&<PresetPrompt path={path} target={preset} keep={()=>open(false,true)} cancel={()=>ask(false)} replace={()=>open(true)}/>}
  </section>;
}
