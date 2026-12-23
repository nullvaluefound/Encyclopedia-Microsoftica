import { focusNextFrame } from './focus';
import { useEffect, useRef, useState } from 'react';
import { curriculum, progress } from '../../domain/learning.ts';
import { title } from '../../domain/atlas.ts';
import { PathLibrary } from './PathLibrary';
import { Artifacts } from './Dossier';
import { EvidenceButton } from './Controls';
import { Icon } from './Icon';
import { ProgressSave } from './ProgressSave';
import { useBench } from './session';

function Check() {
  const { atlas, state, current, dispatch } = useBench();
  const [choice, setChoice] = useState<number | null>(null);
  const [retry, setRetry] = useState(false);
  const lesson = atlas.lesson(current.lessonId);
  const { check } = lesson;
  const attempted = state.study.attempts[lesson.id];
  const { available, next, prerequisite } = progress(atlas, state.study);
  if (!available(lesson)) return <div className="box">
    <p>First complete the prerequisite check for {prerequisite(lesson)?.title ?? 'this learning path'}.</p>
    {next && <button type="button" onClick={() => dispatch({ type: 'lesson', id: next.id })}>Open {next.title}</button>}
  </div>;
  return <div className="box knowledge">
    <h3>Knowledge check · {atlas.chapter?lesson.title:check.outcome}</h3>
    {(!attempted || retry) ? <>
      <fieldset><legend>{check.prompt}</legend>
        {check.choices.map((answer, index) => <label key={answer}>
          <input type="radio" name="answer" checked={choice === index} onChange={() => setChoice(index)} />{answer}
        </label>)}
      </fieldset>
      <button type="button" className="primary" disabled={choice === null} onClick={() => {
        if (choice !== null) dispatch({ type: 'answer', index: choice });
        setRetry(false);
      }}>Check answer</button>
    </> : <>
      <div role="status">
        <b className={attempted.latest === check.answer ? 'positive' : 'warning'}>
          {attempted.latest === check.answer ? 'Correct' : 'Try again'} · {check.choices[attempted.latest]}
        </b>
        <p>{check.rationale}</p>
        <ProgressSave/>
        {attempted.latest !== check.answer && attempted.demonstrated && <p>Your earlier correct answer still counts.</p>}
      </div>
      <div className="actions">
        <EvidenceButton id={check.claimId} label="Why this answer" />
        <button type="button" onClick={() => { setChoice(null); setRetry(true); }}>Retry</button>
        {next && next.id !== lesson.id && <button className="primary" type="button" onClick={() => dispatch({ type: 'lesson', id: next.id })}>Next lesson</button>}
      </div>
    </>}
  </div>;
}

export function Learning() {
  const { atlas, current, state, dispatch } = useBench();
  const { done, total, percent, available, complete, next, prerequisite } = progress(atlas, state.study);
  const {active,nextPath,recommendation} = curriculum(atlas,state.study);
  const step = atlas.lesson(current.lessonId);
  const prior = prerequisite(step);

  const panel = useRef<HTMLElement>(null);
  const previous = useRef(step.id);
  useEffect(() => {
    if (previous.current === step.id || !panel.current) return;
    previous.current = step.id;
    panel.current.scrollTop = 0;
    if (!panel.current.contains(document.activeElement)) panel.current.focus();
  }, [step.id]);
  return <section ref={panel} id="learning-preview" className="surface learning" tabIndex={-1} aria-label="Learning path">
    {active && <small className="lesson-path">{active.title} · Topic {active.position+1} of {active.members.length}</small>}
    <div className="bar"><h2>{atlas.chapter?.title ?? 'File-open path'}</h2><strong className="positive">{percent}%</strong></div>
    <p>{done} of {total} checks demonstrated · Each correct answer earns equal credit. Retries keep prior credit.</p>
    <div className="roadmap">{atlas.records.learningSteps.map((lesson, index) =>
      <button type="button" key={lesson.id} aria-current={lesson.id === step.id ? 'step' : undefined}
        onClick={() => dispatch({ type: 'lesson', id: lesson.id })}>
        <small>{index+1} · {complete(lesson.id) ? '✓ Complete' : !available(lesson) ? '◇ Prerequisite' :
          lesson.id === step.id ? '● Current' : '○ Available'}</small>
        <b>{atlas.chapter ? lesson.title : lesson.check.outcome}</b>
      </button>)}</div>
    <div className="lesson" key={step.id}>
      <h3>{step.title}</h3><p><strong>{step.goal}</strong></p>
      <p>{step.instruction}</p>
      <div className="actions">
        {prior && <button type="button" onClick={() => dispatch({ type: 'lesson', id: prior.id })}>Prerequisite · {prior.title}</button>}
        <button type="button" onClick={() => dispatch({ type: 'select', id: step.termId })}>Define {title(atlas.get(step.termId))}</button>
        <EvidenceButton id={step.id} label="Lesson evidence" />
      </div>
      <div className="actions">{step.componentIds.map((id) =>
        <button type="button" key={id} onClick={() => dispatch({ type: 'select', id })}>{atlas.node(id).shortTitle}</button>)}</div>
      <div className="actions">
        <button type="button" onClick={() => dispatch({ type: 'step', index: atlas.workflow.eventIds.indexOf(step.eventId), reveal: true })}><Icon name="trace" />Show trace step</button>
        <button type="button" onClick={() => {
          dispatch({ type: 'step', index: atlas.workflow.eventIds.indexOf(step.eventId), reveal: true });
          dispatch({ type: 'view', projection: 'layer' });
          focusNextFrame(() => document.getElementById('architecture-workspace')?.focus());
        }}><Icon name="layers" />Show on map</button>
        <button type="button" onClick={() => dispatch({ type: 'pane', pane: 'simulation' })}><Icon name="code" />Try simulation</button>
      </div>
      <Check />
      <Artifacts id={step.id} />
    </div>
    <div className="lesson-saved">
      <PathLibrary topic scope={{title:atlas.label,ids:[atlas.workflow.id]}}/>
      {active&&<PathLibrary scope={{title:active.title,ids:active.members.map(t=>t.id)}}/>}
    </div>
    {next ? <button type="button" className="text-link" onClick={() => dispatch({ type: 'lesson', id: next.id })}>
      Next · {next.title}<Icon name="next" />
    </button> : <p>{done === total ? (atlas.chapter?'All checks passed for this topic.':'All four outcomes demonstrated.') : 'A prerequisite is unavailable. Check the saved state for recovery options.'}</p>}
    {done===total && (recommendation?.next ?
      <button type="button" className="continue-path" onClick={()=>{
        if(recommendation.next) dispatch({type:'lesson',id:recommendation.next.id});
      }}>
        <Icon name="route" size={24}/>
        <span><small>{nextPath===active?'Next topic':'Next path'} · {nextPath?.title}</small>{recommendation.label} · {recommendation.next.title}</span>
        <Icon name="arrow"/>
      </button> : <p className="positive">You’ve completed every learning path.</p>)}
  </section>;
}
