import { useState } from 'react';
import { connectionNote } from '../../domain/content/catalog.ts';
import { fileConditions, fileLimits, relatedTopics } from '../../domain/content/file-open.ts';
import { simulate, simulateLab } from '../../domain/simulation/engine.ts';
import { readLab, recognize, withInput, withSharing } from '../../domain/simulation/recognizer.ts';
import { Dialog } from './Controls';
import { editorTarget, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

type Actions = {
  inspect(id:string, sources?:boolean):void;
  apply(text?:string):void;
};

function TryExample({text,apply}:{text:string|undefined;apply:Actions['apply']}) {
  return text!==undefined ? <button type="button" className="primary" onClick={()=>apply(text)}>
    <Icon name="lab" size={16}/>Try in simulator
  </button> : <>
    <small className="warning">Check your draft before applying a choice. Your text is unchanged.</small>
    <button type="button" onClick={()=>apply()}><Icon name="code" size={16}/>Open editor</button>
  </>;
}

function CompareLab({inspect,apply}:Actions) {
  const {atlas,current,state}=useBench();
  const lab=atlas.chapter?.lab;
  const {language}=atlas.example(current.exampleId);
  const [preview,choose]=useState<string>();
  if(!lab)return null;
  const reading=readLab(lab,language,state.draft);
  const calc=lab.calculation;
  const factor=calc&&'factor'in calc?calc.factor:undefined;
  const argument=reading.ok?reading.ir.argument:undefined;
  const value=preview??argument??lab.options[0]?.value;
  const examples=lab.options.map(option=>({value:option.value,label:option.label}));
  if (reading.ok && reading.index<0) examples.push({value:reading.ir.argument,label:'Draft · '+reading.ir.argument});
  const text=value===undefined?undefined:withInput(lab,language,state.draft,value);
  const result=text===undefined?null:simulateLab(lab,language,text,atlas.model);
  const answer=result?.ok?result.value.outcome:lab.options.find(option=>option.value===value);
  return <section className="experiment" aria-label="Compare outcomes">
    <h3>{lab.title}</h3>
    <p>{lab.assumption}</p>
    {factor&&<p>{factor.name} · {reading.ok?reading.ir.factor:factor.initial} · held constant for this comparison</p>}
    <fieldset className="experiment-choices">
      <legend>Change {lab.parameter}</legend>
      <div className="actions">
        {examples.map(option=><button type="button" key={option.value} onClick={()=>choose(option.value)}
          aria-pressed={option.value===value}>{option.label}</button>)}
      </div>
    </fieldset>
    {answer && <div role="status" className="experiment-result">
      <b>{answer.status} · {answer.output}</b>
      <p>{answer.explanation}</p>
    </div>}
    <div className="bar">
      <TryExample text={text} apply={apply}/>
      <button type="button" className="text-link" onClick={()=>inspect(current.exampleId,true)}>
        <Icon name="book" size={16}/>Example evidence</button>
    </div>
  </section>;
}

function CompareFile({inspect,apply}:Actions){
  const {atlas,state,current}=useBench();
  const {language}=atlas.example(current.exampleId);
  const reading=recognize(language,state.draft);
  const [choices,choose]=useState<number[]>([]);
  const [preview,set]=useState<'read'|'none'>();
  const sharing=preview??(reading.ok?reading.value.share:'read');
  const reasons=fileLimits(choices,atlas.workflow.exclusions);
  const text=withSharing(language,state.draft,sharing);
  const sample=text??withSharing(language,atlas.examples[current.exampleId]??'',sharing);
  const run=sample && !reasons.length ? simulate(language,sample,atlas.model) : null;
  const answer=run?.ok?run.value.outcome:null;
  return <section className="experiment" aria-label="Compare file conditions">
    <h3>What changes the open?</h3>
    <div className="scenario-options">
      {fileConditions.map((field,i)=><label key={field.label}>{field.label}
        <select value={choices[i]??0} onChange={e=>{
          const updated=[...choices];
          updated[i]=Number(e.target.value);
          choose(updated);
        }}>
          {field.choices.map((item,index)=><option key={item.name} value={index}>{item.name}</option>)}
        </select>
      </label>)}
    </div>
    <fieldset className="experiment-choices">
      <legend>Sharing while the handle is open</legend>
      <div className="actions">
        <button type="button" aria-pressed={sharing==='read'} onClick={()=>set('read')}>Share read</button>
        <button type="button" aria-pressed={sharing==='none'} onClick={()=>set('none')}>Exclusive</button>
      </div>
    </fieldset>
    <div role="status" data-unavailable={!!reasons.length} className="experiment-result">
      {answer ? <>
        <b>File opened · {answer.eventIds.length} steps</b>
        <p>{answer.compatibleReader==='blocked'?'Exclusive sharing blocks another reader until the handle closes.':
          'Another compatible reader is allowed by this sharing mode.'} Both choices use the same sequence for the first open.</p>
      </>:<>
        <b>No modeled trace for these conditions</b>
        {reasons.map(item=><p key={item.label}><strong>{item.label}</strong> · {item.reason}</p>)}
      </>}
    </div>
    <div className="bar">
      {reasons.length ? <button type="button" onClick={()=>choose([])}><Icon name="reset" size={16}/>Restore supported conditions</button>
        : <TryExample text={text} apply={apply}/>}
      <button type="button" className="text-link" onClick={()=>inspect(reasons.length?atlas.workflow.id:atlas.explain('share').claimId,true)}>
        <Icon name="book" size={16}/>{reasons.length?'Path evidence':'Sharing evidence'}</button>
    </div>
  </section>;
}

function Connections({inspect}:{inspect:Actions['inspect']}) {
  const {atlas,current}=useBench();
  const event=atlas.event(current.traceId);
  const related=atlas.records.relationships.filter(edge=>!edge.projections.includes('trace'));
  const [picked,pick]=useState('');
  const here=related.find(edge=>edge.id===picked)??related.find(edge=>edge.fromId===event.componentId)??related[0];
  if(!here)return null;
  return <section className="branch-links" aria-label="Related connections">
    <label>Links outside the sequence ({related.length})
      <select value={here.id} onChange={e=>pick(e.target.value)}>
        {related.map(edge=><option key={edge.id} value={edge.id}>{edge.label}</option>)}
      </select>
    </label>
    <div className="actions">
      <b>{atlas.node(here.fromId).shortTitle} → {atlas.node(here.toId).shortTitle}</b>
      {here.condition!=='Illustrated path'&&<small className="badge">{here.condition}</small>}
    </div>
    <p>{connectionNote(atlas.chapter,here)}</p>
    <div className="actions">
      <button type="button" onClick={()=>inspect(here.id)}><Icon name="diagram" size={16}/>Inspect link</button>
      <button type="button" className="text-link" onClick={()=>inspect(here.id,true)}><Icon name="book" size={16}/>Link evidence</button>
    </div>
  </section>;
}

export function Conditions({close,leave=close}:{close():void;leave?():void}) {
  return <Dialog title="Modeled conditions" close={close}>
    <ConditionDetails close={close} leave={leave}/>
  </Dialog>;
}

export function ConditionDetails({close,leave,returnToWalk=false}:{close():void;leave():void;returnToWalk?:boolean}) {
  const {atlas,current,state,active,dispatch}=useBench();
  const event=atlas.event(current.traceId);
  const link=event.relationshipId?atlas.edge(event.relationshipId):null;
  const triggers=atlas.events.flatMap((item,index)=>{
    const edge=item.relationshipId && atlas.edge(item.relationshipId);
    if(!edge || edge.condition==='Illustrated path' || atlas.events.slice(0,index).some(prev=>
      prev.relationshipId && atlas.edge(prev.relationshipId).condition===edge.condition))return [];
    return [{id:item.id,index,condition:edge.condition}];
  });
  function inspect(id:string,sources=false) {
    leave();
    dispatch({type:'select',id,sources});
    focusNextFrame(()=>document.getElementById('dossier-title')?.focus());
  }
  function apply(text?:string) {
    leave();
    if(text!==undefined && text!==state.draft)dispatch({type:'edit',text});
    if(atlas.chapter && text!==undefined)dispatch({type:'model'});
    else dispatch({type:'pane',pane:'simulation'});
    if(text!==undefined)dispatch({type:'simulate',validateOnly:false});
    focusNextFrame(()=>{
      const panel=text===undefined?editorTarget():
        document.querySelector<HTMLElement>('#workpad .model-readout, #workpad .result');
      (panel??document.getElementById('workbench-content'))?.focus();
    });
  }
  return <div className="conditions">
      {returnToWalk&&<button type="button" className="text-link back-to-walk" onClick={close}>
        <Icon name="back" size={16}/>Back to timeline</button>}
      <div className="scenario" data-layer={atlas.node(event.componentId).layer}>
        <div className="bar">
          <span className="eyebrow">Reference path · Step {active+1} of {atlas.events.length}</span>
          <button type="button" className="text-link" onClick={()=>inspect(event.id,true)}><Icon name="book" size={16}/>Step evidence</button>
        </div>
        <h3>{event.title}</h3>
        <p>{event.applicability.scenario} · {event.applicability.conditions.join(', ')}</p>
        {link && <small><code>{link.condition}</code> · {event.epistemicLabel}</small>}
      </div>
      <small>Simulation only · Previewing a change keeps the reference path and draft intact.</small>
      {atlas.chapter?<CompareLab inspect={inspect} apply={apply}/>:<CompareFile inspect={inspect} apply={apply}/>}
      <Connections inspect={inspect}/>
      {triggers.length>0 && <fieldset className="condition-jumps">
        <legend>Jump to the first step with this condition</legend>
        <div className="actions">
          {triggers.map(item=><button type="button" key={item.id} aria-current={active===item.index?'step':undefined} onClick={()=>{
            close();dispatch({type:'step',index:item.index,reveal:true});
          }}>{item.index+1} · {item.condition}</button>)}
        </div>
      </fieldset>}
      <section className="condition-limits" aria-label="Scope">
        <div className="bar"><h3>Scope of this path</h3>
          <button type="button" className="text-link" onClick={()=>inspect(atlas.workflow.id,true)}>
            <Icon name="book" size={16}/>Workflow evidence</button></div>
        <p>{atlas.workflow.applicability.conditions.join(' · ')}</p>
        {atlas.workflow.exclusions.map(item=>{
          const topic=atlas.chapter?undefined:atlas.directory.slices.get(relatedTopics[item.id]??'');
          return <div key={item.id}>
            <p>{!atlas.chapter&&<><b>{item.label}</b> · </>}{item.rationale}</p>
            {topic&&<button type="button" className="text-link" onClick={()=>{
              leave();
              dispatch({type:'topic',id:topic.id,pane:'architecture'});
              focusNextFrame(()=>document.getElementById('workbench-content')?.focus());
            }}>Explore {topic.label}<Icon name="next" size={14}/></button>}
          </div>;
        })}
      </section>
    </div>;
}
