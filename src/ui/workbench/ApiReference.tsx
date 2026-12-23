import { ListingButton } from './ListingButton';
import { useContext, useMemo, useState } from 'react';
import { highlightArgument, readGuide } from '../../application/code-guide.ts';
import { switchText } from '../../application/workbench.ts';
import { fileGuide } from '../../domain/content/file-open.ts';
import { Arguments } from './Arguments';
import { LocalLink } from './Article';
import { GuidedListing } from './CodeGuide';
import { CompareButton } from './Compare';
import { Artifacts } from './Dossier';
import { Icon } from './Icon';
import { FileLinks } from './FileButton';
import { StepTarget } from './StepButton';
import { focusAfterOpen, focusNextFrame } from './focus';
import { useBench } from './session';
import '../styles/api-reference.css';

export function ApiReference(){
  const {atlas,state,current,dispatch}=useBench();
  const target=useContext(StepTarget);
  const [preview,choose]=useState('');
  const examples=atlas.records.languageExamples;
  const example=atlas.example(preview||current.exampleId);
  const same=example.id===current.exampleId;
  const renderings=useMemo(()=>examples.map(entry=>{
    const converted=entry.id===current.exampleId?{ok:true,value:state.draft}:switchText(atlas,state,entry.id);
    const source=converted.ok&&converted.value?readGuide(atlas,entry,converted.value):undefined;
    return {entry,source,reading:source??readGuide(atlas,entry,atlas.examples[entry.id]??'')};
  }),[atlas,examples,state,current.exampleId]);
  const version=renderings.find(item=>item.entry.id===example.id);
  const source=version?.source;
  const reading=version?.reading;
  if(!reading?.signature)return <section className="surface learning" role="alert">This topic has no parameter guide.</section>;
  const anchor=atlas.node(atlas.labAnchor);
  const lab=atlas.chapter?.lab;
  const contract=lab?.guide??fileGuide;
  const at=(current.apiPart??0)-1;
  const point=highlightArgument(reading,at).field;
  const line=reading.signature.args[at]?.range;
  const parameter=reading.signature.args[at];
  const edited=atlas.examples[current.exampleId]!==state.draft;
  const status=!source?'Starter example · your draft could not be mapped':!edited?'Starter example':
    same?'Your edited example':'Mapped from your editor';
  function edit(){
    if(source){
      const range={...point.range};
      if(!same)dispatch({type:'language',id:example.id,replace:false});
      if(same&&target.current)target.current(range);
      else target.pending={exampleId:example.id,range};
      choose('');
    }
    dispatch({type:'pane',pane:'simulation'});
    focusAfterOpen('editor');
  }
  return <article className="surface learning reading api-page" id="api-reference" tabIndex={-1} aria-labelledby="api-title">
    <div className="reading-body" data-layer={anchor.layer}>
      <header className="reading-intro">
        <div className="api-heading">
        <div>
          <small>{lab?.helper?'Fictional teaching helper':'API reference'} · {atlas.label}</small>
          <h2 id="api-title"><code>{atlas.call}</code></h2>
        </div>
        <div className="actions api-tools">
          <button type="button" onClick={()=>{
            dispatch({type:'step',index:reading.anchor,reveal:true});
            focusNextFrame(()=>document.querySelector<HTMLButtonElement>('#workpad [data-action=trace]')?.focus());
          }}><Icon name="trace"/>Trace call · {reading.anchor+1}</button>
          <button type="button" onClick={()=>{dispatch({type:'navigate',route:'article'});focusAfterOpen('article');}}>
            <Icon name="book" size={16}/>Read article
          </button>
          <ListingButton language={example.language}/>
          <LocalLink api/>
        </div>
        </div>
        <p>{contract.input}</p>
        <FileLinks api/>
      </header>
      <div className="api-binding">
        <fieldset className="api-examples">
          <legend>Inspect an example</legend>
          <div>{examples.map(entry=>
            <button key={entry.id} type="button" onClick={()=>choose(entry.id)} aria-pressed={entry.id===example.id}>
              {entry.title}
            </button>)}</div>
        </fieldset>
        <small>{status} · Simulation only</small>
        <div className="api-reader">
          <Arguments reading={reading} index={at} choose={index=>dispatch({type:'api-part',index:index+1})}/>
          <div className="guide api-code">
            <GuidedListing key={example.id} reading={reading} field={point} argument={line?at:-1} cue={undefined}/>
            <div className="actions">
              <button type="button" className="primary" onClick={edit}><Icon name="code" size={16}/>
                {source?'Edit in '+example.title:'Return to my draft'}
              </button>
              {source&&<CompareButton labelled otherId={example.id}/>}
            </div>
          </div>
        </div>
        <section className="language-forms">
          <h3>{parameter?<code>{parameter.name}</code>:'Call site'} across languages</h3>
          <small>Choose a row to preview the expression in context.</small>
          {renderings.map(({entry,reading:version})=>{
            const value=parameter?version?.signature?.args[at]?.code:version?.call.code;
            return <button type="button" key={entry.id} aria-pressed={entry.id===example.id}
              onClick={()=>choose(entry.id)}>
              <span>{entry.title}</span>{value?<code>{value}</code>:<em>Handled by binding</em>}
            </button>;
          })}
        </section>
        <small>{example.subset}</small>
      </div>
      <section className="reading-section">
        <h3>How to read the result</h3>
        <p>{contract.result}</p>
        {lab&&<p>{lab.assumption}</p>}
        <button type="button" onClick={()=>{
          dispatch({type:'select',id:atlas.labAnchor,preservePane:true});
          dispatch({type:'reveal',id:atlas.labAnchor});
          focusAfterOpen('map');
        }}><Icon name="diagram"/>Locate {anchor.shortTitle}</button>
        <p>{anchor.responsibility}</p>
      </section>
      <section className="reading-section">
        <h3>Example sources</h3>
        <ul className="reading-sources">
          {example.sourceIds.map(id=>{
            const item=atlas.get(id);
            return item.kind==='source'&&<li key={id}>
              <button type="button" className="text-link" onClick={()=>{
                dispatch({type:'select',id,sources:true});focusAfterOpen('context');
              }}><Icon name="source" size={15}/>{item.title}</button>
            </li>;
          })}
        </ul>
      </section>
      <section className="reading-section">
        <h3>Notes on {anchor.title}</h3>
        <Artifacts id={anchor.id}/>
      </section>
    </div>
  </article>;
}
