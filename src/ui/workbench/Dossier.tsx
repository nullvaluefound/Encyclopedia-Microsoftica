import {OfficeButton} from './OfficeButton';
import { ExperimentButton } from './ExperimentButton';
import { ListingButton } from './ListingButton';
import { useLayoutEffect, useRef, useState } from 'react';
import { anchorable, title, type Entity, type Evidence, type Source } from '../../domain/atlas.ts';
import { replacementReason } from '../../application/workbench.ts';
import { savedScene } from '../../domain/stories.ts';
import { canWrite, fitsNote } from '../../domain/learning.ts';
import { connectionNote } from '../../domain/content/catalog.ts';
import { QuickFacts, MiniDiagram, OtherTopics } from './Inspector';
import { NeighborhoodButton } from './Neighborhood';
import { BranchButton } from './BranchButton';
import { layerLabels } from './labels';
import { CompareButton } from './Compare';
import { ReferenceLink } from './ReferenceLink';
import { ExampleSnippet } from './ExampleSnippet';
import { ExampleContext } from './ExampleContext';
import { ProgramLinks } from './ProgramButton';
import { SourceButton } from './SourceButton';
import { FileLinks } from './FileButton';
import { Confirm, EvidenceButton, Tabs } from './Controls';
import { PanePosition } from './PanePosition';
import { Icon } from './Icon';
import { BreakableName } from './BreakableName';
import { Outcome } from './Outcome';
import { focusAfterOpen } from './focus';
import { useBench } from './session';

export function Artifacts({ id, pause }: { id: string; pause?():void }) {
  const { atlas, state, saved, dispatch, saving } = useBench();
  const [open, toggle] = useState(false);
  const [problem, warn] = useState('');
  const item = state.study.artifacts[id];
  const target=savedScene(atlas.directory,id);
  const entity=target?.event??atlas.get(id);
  if (!anchorable(entity)) return null;
  if (!item && !canWrite(atlas,state.study.artifacts,id,'')) return <p className="warning">
    Your library is full. Shorten a note or remove an item in Bookmarks to free space.
  </p>;
  return <div className="artifact" onFocusCapture={pause} onPointerDownCapture={pause}>
    <div className="actions">
      <button type="button" aria-pressed={!!item?.bookmark} className="bookmark"
        onClick={() => { pause?.(); dispatch({ type: 'artifact', id, toggle: true }); }}>
        <Icon name="bookmark" size={16} />{item?.bookmark ? 'Bookmarked' : 'Bookmark'}{target?' step':''}
      </button>
      <button type="button" aria-expanded={open} onClick={() => { pause?.(); if (!open) dispatch({ type: 'pause' }); toggle(!open); }}>
        <Icon name="note" size={16} />{item?.note ? 'Edit note' : 'Add note'}
      </button>
      {item && <small>{saving ? 'Saving…' : saved.mode === 'unsaved' ? 'Save failed' : ['durable','migrated'].includes(saved.mode) ? 'Saved locally' : 'In this tab'}</small>}
    </div>
    {open && <label>Private note · {target?.scene.label??title(entity)}
      <textarea value={item?.note ?? ''} maxLength={2000} rows={3} spellCheck={false}
        onChange={(event) => {
          const note = event.target.value;
          warn(!fitsNote(note)?'This edit contains too many escaped characters.':
            !canWrite(atlas,state.study.artifacts,id,note)?'Your library is full. Shorten a note to free space.':'');
          dispatch({ type: 'artifact', id, note });
        }} />
      {problem && <small role="alert">{problem} The previous note is unchanged.</small>}
      <small>{item?.note.length ?? 0} / 2000 · Private note</small>
    </label>}
  </div>;
}

function Trust({ entity }: { entity: Evidence }) {
  return <dl className="facts">
    <dt>Evidence</dt><dd>{entity.epistemicLabel}</dd>
    <dt>Confidence</dt><dd>{entity.confidence.level} · {entity.confidence.rationale}</dd>
    <dt>Applies to</dt><dd>{entity.applicability.windowsFamilies.join(', ')} · {entity.applicability.scenario}</dd>
    <dt>Assumes</dt><dd>{entity.applicability.conditions.join(', ') || 'No additional conditions'}</dd>
    <dt>Excludes</dt><dd>{entity.applicability.exclusions.join(', ') || 'No other exclusions'}</dd>
    <dt>Review</dt><dd>{entity.reviewState==='source-linked'
      ? 'Source-linked · Independent technical review pending'
      : entity.reviewState}</dd>
  </dl>;
}

function Citation({ source }: { source: Source }) {
  return <article className="box citation">
    <small>{source.publisher} · {source.evidenceRole} · {source.reviewState}</small>
    <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
      {source.title}<Icon name="source" size={16} />
    </a>
    <p>{source.locator}</p>
    <p>{source.applicability.windowsFamilies.join(', ')} · {source.applicability.scenario}</p>
    <p>Accessed {source.accessedAt} · {source.reviewState==='source-linked'?'Reference checked':'Reviewed'} {source.reviewedAt}</p>
      {source.updatedAt && <p>Source updated {source.updatedAt}</p>}
      {source.upstreamAsset && <p>{source.upstreamAsset}</p>}
      {source.upstreamVersion && <p>Version {source.upstreamVersion}</p>}
      {source.reviewState === 'qualified-stale' && <p className="warning">This source needs another review. The recorded attribution is retained.</p>}
    <p>{source.license.name} · {source.license.mode}</p>
    <small>{source.license.usageNote} {source.usageNote}</small>
    <SourceButton url={source.url}/>
  </article>;
}

function Explanation({ entity }: { entity: Entity }) {
  const { atlas, dispatch } = useBench();
  switch (entity.kind) {
    case 'source': return <Citation source={entity} />;
    case 'claim': return <button type="button" onClick={() => dispatch({ type: 'select', id: entity.subjectId })}>
      {atlas.node(entity.subjectId).title}<Icon name="next" /></button>;
    case 'component': return <>
      <p>{entity.responsibility}</p>
      {!atlas.chapter && entity.aliases.length > 0 && <small>Also indexed as {entity.aliases.join(', ')}</small>}
    </>;
    case 'relationship': return <>
      <p className="direction">{atlas.node(entity.fromId).title} → {atlas.node(entity.toId).title}</p>
      {atlas.chapter && <p>{connectionNote(atlas.chapter,entity)}</p>}
      <p>{entity.relationshipType} · <code>{entity.condition}</code></p>
      <p>{entity.projections.includes('trace') ? atlas.workflow.title : 'Outside the selected workflow'}</p>
    </>;
    case 'trace-event': return <p>{entity.summary}</p>;
    case 'glossary-term': {
      const id=atlas.componentOf(entity);
      return <>
        <p>{entity.definition}</p>
        {id&&<button type="button" className="term-subject" onClick={()=>{
          dispatch({type:'select',id});focusAfterOpen('context');
        }}>
          <Icon name="diagram" size={16}/>Inspect {atlas.node(id).title}<Icon name="next" size={15}/>
        </button>}
        {atlas.records.learningSteps.filter(step=>step.termId===entity.id).map(step=>
          <button type="button" key={step.id} className="text-link" onClick={()=>{
            dispatch({type:'lesson',id:step.id});focusAfterOpen('lesson');
          }}><Icon name="book" size={16}/>Study · {step.title}</button>)}
      </>;
    }
    case 'language-example': return <p>{entity.subset}</p>;
    case 'learning-step': return <>
      <p>{entity.goal}</p><p>{entity.instruction}</p>
      <button type="button" onClick={() => dispatch({ type: 'lesson', id: entity.id })}>Open lesson</button>
    </>;
    case 'workflow': return <>{atlas.chapter && <><p>{atlas.chapter.description}</p><p>{atlas.chapter.model}</p></>}{entity.exclusions.map((item) => <p key={item.id}><b>{item.label}</b> · {item.rationale}</p>)}</>;
  }
}

function Neighbors({id}: {id:string}) {
  const {atlas, dispatch} = useBench();
  const links = atlas.related(id);
  if (!links.length) return null;
  return <div className="neighbors">
    <h3>Direct connections</h3>
    <div className="actions">
      {links.map((link) => {
        const outgoing = id === link.fromId;
        const node = atlas.node(outgoing ? link.toId : link.fromId);
        return <button type="button" key={link.id} data-layer={node.layer} title={link.label}
          aria-label={`${outgoing ? 'Go to' : 'Upstream from'} ${node.title}, ${link.label}`}
          onClick={() => dispatch({ type:'select', id:node.id })}>
          <Icon name={outgoing ? 'next' : 'back'} size={15} />{node.shortTitle}
        </button>;
      })}
    </div>
  </div>;
}

function Terms({id}:{id:string}){
  const {atlas,dispatch}=useBench();
  const terms=atlas.records.glossaryTerms.filter(term=>atlas.componentOf(term)===id);
  if(!terms.length)return null;
  return <div className="neighbors term-links">
    <h3>Glossary</h3>
    <div className="actions">
      {terms.map(term=><button type="button" key={term.id} onClick={()=>{
        dispatch({type:'select',id:term.id});focusAfterOpen('context');
      }}><Icon name="book" size={15}/>{term.term}</button>)}
    </div>
  </div>;
}

function Related({ entity }: { entity: Entity }) {
  const { atlas, current, dispatch } = useBench();
  const id = atlas.componentOf(entity);
  const links = entity.kind === 'relationship' ? [entity] : id ? atlas.related(id) : [];
  const events = atlas.events.filter((e) => entity.kind === 'relationship' ? e.relationshipId === entity.id : e.componentId === id);
  return <div className="column">
    {id&&<NeighborhoodButton id={id}/>}
    <OtherTopics entity={entity}/>
    {links.length === 0 && <p>No directed connections for this record. Explore the workflow for context.</p>}
    {links.map((link) => <div className="box" key={link.id}>
      <button type="button" className="text-link" onClick={() => dispatch({ type: 'select', id: link.id })}>
        {link.label}
      </button>
      <div className="actions">
        <button type="button" onClick={() => dispatch({ type: 'select', id: link.fromId })}>{atlas.node(link.fromId).shortTitle}</button>
        →<button type="button" onClick={() => dispatch({ type: 'select', id: link.toId })}>{atlas.node(link.toId).shortTitle}</button>
      </div>
      {atlas.chapter && <p>{connectionNote(atlas.chapter,link)}</p>}
      <small>{link.relationshipType} · {link.condition}</small> <EvidenceButton id={link.id} />
    </div>)}
    {events.map((e) => <button key={e.id} type="button"
      onClick={() => dispatch({ type: 'step', index: atlas.workflow.eventIds.indexOf(e.id), reveal: true })}>
      <Icon name="trace" />{e.title}</button>)}
    <button type="button" onClick={() => dispatch({ type: 'view', projection: current.projection })}>Return to architecture</button>
  </div>;
}

const tabs = ['Overview','Links','Sources','Code'] as const;
export function Dossier() {
  const { atlas, state, current, active, dispatch } = useBench();
  const selected = atlas.get(current.selectedId);
  const label = selected.kind === 'component'
    ? [...new Set([layerLabels[selected.layer][0], selected.componentType.replaceAll('-', ' ')].map((part) => part.toUpperCase()))].join(' · ')
    : selected.kind.replaceAll('-', ' ');
  const sourceIds = 'sourceIds' in selected ? selected.sourceIds : [selected.id];
  const claims = atlas.claimsFor(selected);
  const tab = current.tab;
  const answer = state.labResult?.outcome;
  const trial = answer && selected.id==='component.'+answer.focus ? answer : undefined;
  const lesson = atlas.lesson(current.lessonId);
  const scroll = useRef<HTMLDivElement>(null);
  const itemId = atlas.workflow.id+'/'+selected.id;
  const offsets = useRef(new Map<string, number>());
  // Commit the chosen topic and its initial focus together. A delayed
  // title focus could steal the next action from an assistive technology.
  const previewId = useRef('');
  function preview(topic:string) {
    previewId.current=topic+'/'+selected.id;
    dispatch({type:'topic',id:topic,selectedId:selected.id,tab:'Code',pane:'context'});
  }
  useLayoutEffect(() => {
    const panel = scroll.current;
    const opened = previewId.current === itemId && tab === 'Code';
    previewId.current = '';
    if (!panel) return;
    if (opened) {
      panel.scrollTop=0;
      document.getElementById('dossier-title')?.focus({preventScroll:true});
      document.getElementById('study-inspector')?.scrollIntoView({block:'nearest'});
      return;
    }
    if (panel.contains(document.activeElement)) return;
    panel.scrollTop = trial && tab==='Overview' ? 0 : offsets.current.get(`${itemId}/${tab}`) ?? 0;
  }, [itemId, tab, trial]);
  const event = atlas.events[active];
  const trace = event && event.componentId === selected.id && <div className="trace-note">
    <small>{atlas.chapter?'Reference trace':'Trace'} {active+1} · {event.epistemicLabel} · Teaching model</small>
    <p>{event.summary}</p><EvidenceButton id={event.id} label="Event evidence" />
  </div>;
  const example = selected.kind === 'language-example' ? selected : atlas.example(current.exampleId);
  const [question, ask] = useState<{ id: string; reason: string } | null>(null);
  function openExample(id: string, replace = false) {
    if (id !== current.exampleId) {
      const reason = replace ? '' : replacementReason(atlas, state, id);
      if (reason) { ask({ id, reason }); return; }
      dispatch({ type: 'language', id, replace });
    } else if(selected.kind==='language-example' && selected.id!==id) {
      dispatch({type:'select',id,preservePane:true});
      dispatch({type:'tab',tab:'Code'});
    }
    ask(null);
    dispatch({ type: 'pane', pane: 'simulation' });
  }
  return <aside className="surface dossier" id="study-inspector" data-region="aside" aria-label="Study dossier" data-chapter={!!atlas.chapter}>
    <div className="dossier-head" data-layer={selected.kind === 'component' ? selected.layer : ''}
      data-entry={!!atlas.directory.catalog&&selected.kind==='component'}>
      <div className="bar"><span className="eyebrow">{label}</span>
        <span className="badge">{'epistemicLabel' in selected ? selected.epistemicLabel : selected.reviewState}</span>
      </div>
      <h2 id="dossier-title" tabIndex={-1}><BreakableName name={selected.kind === 'claim' ? atlas.node(selected.subjectId).title : title(selected)}/></h2>
      <small>{selected.applicability.windowsFamilies.join(' · ')}</small>
      {atlas.directory.catalog&&selected.kind==='component'&&<button type="button" className="open-component"
        title={'Read the encyclopedia entry for '+selected.title} aria-label={'Read entry for '+selected.title}
        onClick={()=>{
          if(current.entryId===selected.id)dispatch({type:'pane',pane:'architecture'});
          else dispatch({type:'navigate',route:'component'});
          focusAfterOpen('component');
        }}>
        <Icon name="blocks" size={16}/>Entry
      </button>}
    </div>
    <Tabs values={tabs} value={tab} panel="dossier-tab" label="Dossier" choose={(tab) => dispatch({ type: 'tab', tab })} />
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard users must reach the scrollable tab panel. */}
    <div ref={scroll} className="dossier-scroll" id="dossier-tab" role="tabpanel" tabIndex={0}
      onScroll={(event) => offsets.current.set(`${itemId}/${tab}`,event.currentTarget.scrollTop)}
      aria-labelledby={`dossier-tab-tab-${tabs.indexOf(tab)}`}>
      <PanePosition/>
      {tab === 'Overview' && <>
        {(!atlas.chapter || selected.kind!=='component') && <h3>{selected.kind === 'component' ? 'Responsibility' : 'In this workflow'}</h3>}
        {selected.kind === 'claim' && <p>{selected.statement}</p>}
        <Explanation entity={selected} />
        {trial && current.lower!=='trace' ? <>
          <div className="trace-note trial-note">
            <small>Your simulation · {atlas.chapter?.lab.parameter} <b>{state.labResult?.ir.argument}</b>
              {atlas.chapter?.lab.calculation&&'factor'in atlas.chapter.lab.calculation&&
                <> · {atlas.chapter.lab.calculation.factor.name} <b>{state.labResult?.ir.factor}</b></>}
            </small>
            <Outcome status={trial.status}>{trial.status} · {trial.output}</Outcome>
            <p>{trial.explanation}</p>
            <EvidenceButton id={current.exampleId} label="Example evidence"/>
          </div>
          {trace&&<details key={trial.key}><summary>Reference trace · Step {active+1}</summary>{trace}</details>}
        </> : trace}
        {atlas.chapter && selected.kind==='component' && <>
          <QuickFacts node={selected}/>
          <MiniDiagram node={selected}/>
          <ExperimentButton component={selected.id}/>
          <OfficeButton component={selected.id}/>
        </>}
        {selected.kind==='component'&&<FileLinks component={selected.id}/>}
        {!(selected.kind==='workflow'&&current.route==='article'||selected.id===atlas.labAnchor&&current.route==='api'||selected.id===current.entryId)&&
          <Artifacts key={selected.id} id={selected.id} />}
        {selected.kind === 'component' && <Neighbors id={selected.id} />}
        {selected.kind === 'component' && <Terms id={selected.id}/>}
        {selected.kind==='component'&&<div className="related-maps">
          <NeighborhoodButton id={selected.id}/>
          <BranchButton target={{component:selected.id,topic:atlas.workflow.id}}/>
        </div>}
        {!atlas.chapter && selected.kind==='component' && <MiniDiagram node={selected}/>}
        <OtherTopics entity={selected}/>
        {selected.kind !== 'source' && (atlas.chapter ? <details><summary>Evidence and scope</summary><Trust entity={selected}/></details>
          : <><h3>Evidence and scope</h3><Trust entity={selected} /></>)}
        {claims.filter((claim) => claim.id !== selected.id && !(atlas.chapter&&selected.kind==='component')).map((claim) => <div key={claim.id} className="box">
          <p>{claim.statement}</p><EvidenceButton id={claim.id} label="Claim evidence" />
        </div>)}
        <button type="button" className="text-link" onClick={() => dispatch({ type: 'lesson', id: lesson.id })}>
          <Icon name="book" />{lesson.title}</button>
      </>}
      {tab === 'Links' && <Related entity={selected} />}
      {tab === 'Sources' && <>
        <h3>Sources and evidence</h3>
        {selected.kind !== 'source' && <Trust entity={selected} />}
        {sourceIds.map((id) => <Citation key={id} source={atlas.get(id) as Source} />)}
        <p>Links open Microsoft Learn separately. If a page is unavailable, use the locator and review date above to assess this claim.</p>
        {claims.map((claim) => <div className="box" key={claim.id}>
          <p>{claim.statement}</p>
          {claim.id !== selected.id && <EvidenceButton id={claim.id} label="Inspect claim sources" />}
        </div>)}
      </>}
      {tab === 'Code' && <>
        <p className="safety">Simulation only · Text is never executed.</p>
        {atlas.directory.catalog&&selected.kind==='component'&&<ExampleContext key={itemId} node={selected} preview={preview}/>}
        {selected.kind==='component'&&<ProgramLinks id={selected.id}/>}
        <h3>{example.title} · {atlas.chapter?.lab.call ?? atlas.pack.scenario.disposition}</h3>
        {atlas.chapter && <><p>{atlas.chapter.lab.task}</p>
          <small>{atlas.chapter.lab.helper?'Teaching helper':'Example'} · {atlas.label}</small></>}
        <ExampleSnippet example={example}/>
        <p>{example.subset}</p>
        <ListingButton language={example.language}/>
        <FileLinks api/>
        <div className="actions example-choices">{atlas.records.languageExamples.map(ex=><button type="button" key={ex.id}
          aria-pressed={example.id===ex.id} onClick={()=>openExample(ex.id)}>{ex.title}</button>)}</div>
        <div className="actions">
          <button type="button" className="primary" onClick={() => openExample(example.id)}>Open simulator</button>
          <ReferenceLink/>
          <CompareButton labelled otherId={example.id}/>
        </div>
        {atlas.chapter && <div className="contract-guide">
          <h3>Read the call</h3><p>{atlas.chapter.lab.guide.input}</p>
          <h3>Interpret the result</h3><p>{atlas.chapter.lab.guide.result}</p>
        </div>}
        {question && <Confirm title="Replace edits" message={question.reason}
          cancel={() => ask(null)} accept={() => openExample(question.id, true)} />}
        <EvidenceButton id={example.id} label="Example evidence" />
      </>}
    </div>
  </aside>;
}
