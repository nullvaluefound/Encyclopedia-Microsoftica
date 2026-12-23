import {InvestigationButton} from './InvestigationButton';
import {localAddress} from '../../application/activity-link.ts';
import {OfficeButton} from './OfficeButton';
import { ExperimentButton } from './ExperimentButton';
import { useState } from 'react';
import { GuideButton } from './GuideButton';
import { hashFor } from '../../application/navigation.ts';
import { fileGuide } from '../../domain/content/file-open.ts';
import { articleContext, reading } from '../../domain/reference.ts';
import { CompareButton } from './Compare';
import { EvidenceButton } from './Controls';
import { Artifacts } from './Dossier';
import { dialogOpener, focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { layerLabels } from './labels';
import { useBench } from './session';
import { ReferenceLink } from './ReferenceLink';
import { RelatedStories } from './RelatedStories';

import { ReadingDiagram } from './ReadingDiagram';
import { ReadingPlace, jump, type Places } from './ReadingPlace';

export function LocalLink({api=false,component=false}:{api?:boolean;component?:boolean}) {
  const {atlas,current}=useBench();
  const [shown,show]=useState(false);
  const portable=location.protocol==='file:';
  const url=localAddress(location,hashFor(atlas,{...current,route:component?'component':api?'api':'article'}));
  return <>
    <button type="button" className="text-link" aria-expanded={shown} onClick={()=>show(!shown)}>
      <Icon name="copy" size={15}/>Local link
    </button>
    {shown&&<label className="local-link">{component?'Component and selected topics':api?'Reference and selected field':'Article and selected step'} · {portable?'paste this fragment into atlas search':'paste into search here or use the part starting with #/ in any copy'}
      <input readOnly value={url} onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()}/>
    </label>}
  </>;
}

function Steps() {
  const {atlas,dispatch,active}=useBench();
  return <ol className="reading-path" aria-label="Article steps">
    {atlas.events.map((event,index)=>{
      const node=atlas.node(event.componentId);
      return <li key={event.id} data-layer={node.layer}>
        <button type="button" className="reading-step" id={'reading-step-'+index} data-reading-place={'step-'+index} aria-current={active===index?'step':undefined}
          onClick={()=>{
            dispatch({type:'step',index,reveal:true});
            dispatch({type:'pane',pane:'architecture'});
          }} title="Select this step">
          <strong>{String(index+1).padStart(2,'0')}</strong>
          <span><small>{layerLabels[node.layer][0]} · {node.title}</small><b>{event.title}</b></span>
          <Icon name="trace" size={17}/>
        </button>
        <p>{event.summary}</p>
        <div className="actions">
          <button type="button" className="text-link" onClick={()=>{
            dispatch({type:'select',id:node.id});
            focusAfterOpen('context');
          }}><Icon name="inspector" size={16}/>Inspect {node.shortTitle}</button>
          <EvidenceButton id={event.id} label={'Step '+(index+1)+' sources'}/>
        </div>
      </li>;
    })}
  </ol>;
}

export function Article({walk,browse,places}:{walk():void;browse():void;places:Places}) {
  const {atlas,current,dispatch}=useBench();
  const copy=reading(atlas);
  if(!copy)return null;
  const {workflow,chapter,records}=atlas;
  const topic=atlas.directory.slices.get(workflow.id);
  const next=atlas.directory.slices.get('workflow.'+copy.compare);
  const lab=chapter?.lab;
  const guide=lab?.guide??fileGuide;
  const {scope,limit}=articleContext(workflow,chapter);
  const example=atlas.example(current.exampleId);
  const paths=atlas.directory.catalog?.curriculum.find(track=>track.topics.includes(workflow.id.slice(9)));
  const lead=atlas.node(atlas.startNode);
  function experiment(){
    dispatch({type:'select',id:atlas.labAnchor,preservePane:true});
    dispatch({type:'pane',pane:'simulation'});
    focusAfterOpen('editor');
  }
  return <article id="article" className="surface learning reading" aria-labelledby="reading-title" tabIndex={-1}>
    <div className="reading-body reading-header" data-layer={lead.layer}>
      <ReadingPlace places={places} browse={browse}/>
      <header className="reading-intro">
        <small>{topic?.group} · {atlas.label}</small>
        <h2 id="reading-title" data-reading-place="title" tabIndex={-1}>{copy.question}</h2>
        <p>{copy.context}</p>
        <p className="reading-answer"><b>Short answer</b> {copy.answer}</p>
        <div className="actions">
          <button type="button" aria-haspopup="dialog" onClick={dialogOpener(walk)}><Icon name="play" size={16}/>Walkthrough</button>
          <button type="button" onClick={()=>jump('experiment')}><Icon name="lab" size={16}/>Experiment</button>
          <button type="button" onClick={()=>jump('glossary')}>Key terms</button>
          <button type="button" onClick={()=>jump('references')}>References</button>
          <LocalLink/>
          <InvestigationButton where="article"/>
          <GuideButton selection={{title:atlas.label,ids:[workflow.id]}}/>
        </div>
        <small className="lookup-tip"><Icon name="search" size={15}/><span>Select words and choose <b>Look up</b> or press <kbd>F2</kbd> for definitions and sources.</span></small>
        <RelatedStories/>
      </header>
      <ReadingDiagram/>
      <Artifacts id={workflow.id}/>
      <section className="reading-section">
        <span className="eyebrow">How it works · {atlas.events.length} steps</span>
        <h3 id="reading-steps" data-reading-place="steps" tabIndex={-1}>{workflow.title}</h3>
        <p>{scope}</p>
        <small>Select a step to follow it in the trace. Open its sources to check the explanation.</small>
        <Steps/>
        <div className="reading-limit">
          <h3 id="reading-limit" data-reading-place="limit" tabIndex={-1}>Where this example stops</h3>
          <p>{limit}</p>
          <EvidenceButton id={workflow.id} label="Scope and evidence"/>
        </div>
      </section>
      <section className="reading-section">
        <span className="eyebrow">Experiment · {lab?.helper?'Teaching helper':'Code example'}</span>
        <h3 id="reading-experiment" data-reading-place="experiment" tabIndex={-1}><code>{atlas.call}</code></h3>
        <p>{copy.experiment}</p>
        {lab?.helper&&<small>This teaching function is fictional. It illustrates how the concept works.</small>}
        <dl className="reading-guide">
          <dt>Input</dt><dd>{guide.input}</dd>
          <dt>Result</dt><dd>{guide.result}</dd>
        </dl>
        <div className="actions">
          <button type="button" className="primary" onClick={experiment}><Icon name="code"/>Try in {example.title}</button>
          <ReferenceLink/>
          <ExperimentButton/>
          <OfficeButton/>
          <CompareButton labelled/>
          <EvidenceButton id={example.id} label="Example sources"/>
        </div>
        <small>Simulation only · No code runs. Your current edits are kept.</small>
      </section>
      <section className="reading-section">
        <h3 id="reading-glossary" data-reading-place="glossary" tabIndex={-1}>Key terms</h3>
        <dl className="reading-terms">
          {records.glossaryTerms.map(term=><div key={term.id}><dt>
            <button type="button" data-term={term.id} className="text-link" onClick={()=>{dispatch({type:'select',id:term.id});focusAfterOpen('context');}}>
              {term.term}<Icon name="next" size={14}/>
            </button>
          </dt><dd>{term.definition}</dd></div>)}
        </dl>
      </section>
      <section className="reading-section">
        <h3 id="reading-references" data-reading-place="references" tabIndex={-1}>References</h3>
        <p>The steps describe one teaching model. For each source, check its scope, section and review date in the dossier.</p>
        <ul className="reading-sources">
          {[...new Set([...workflow.sourceIds,...example.sourceIds])].map(id=>{
            const source=atlas.get(id);
            return source.kind==='source'&&<li key={id}>
              <button type="button" className="text-link" onClick={()=>{dispatch({type:'select',id,sources:true});focusAfterOpen('context');}}>
                <Icon name="source" size={15}/>{source.title}
              </button>
            </li>;
          })}
        </ul>
      </section>
      <section className="reading-section">
        <span className="eyebrow">{paths?.title}</span>
        <h3 id="reading-check" data-reading-place="check" tabIndex={-1}>Test your understanding</h3>
        <p>{atlas.lesson(current.lessonId).check.prompt}</p>
        <button type="button" onClick={()=>{dispatch({type:'navigate',route:'learn'});focusAfterOpen('lesson');}}>Open lesson<Icon name="next"/></button>
        {next&&<button type="button" className="read-next" onClick={()=>{
          dispatch({type:'topic',id:next.id,route:'article'});
          focusAfterOpen('article');
        }}><span><small>Related article · {next.label}</small>{copy.bridge}</span><Icon name="next"/></button>}
        <button type="button" className="text-link" onClick={()=>jump('title')}><Icon name="up" size={16}/>Back to top</button>
      </section>
    </div>
  </article>;
}
