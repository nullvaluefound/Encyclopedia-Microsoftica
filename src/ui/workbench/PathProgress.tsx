import {useContext, useState} from 'react';
import {curriculum} from '../../domain/learning.ts';
import {PracticeTarget} from './CodeGuide';
import {title} from '../../domain/atlas.ts';
import {PathLibrary} from './PathLibrary';
import {GuideButton} from './GuideButton';
import {focusAfterOpen} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/path-progress.css';

type Options={open(id:string):void;close():void;rebuild(id:string):void};
export function PathProgress({open,close,rebuild}:Options){
  const {atlas,state,dispatch,current:context,active:step}=useBench();
  const {study}=state;
  const {paths,active,nextPath}=curriculum(atlas,study);
  const [shown,select]=useState(active?.title??'');
  const practice=useContext(PracticeTarget);
  const path=paths.find(p=>p.title===shown)??active;
  if(!path)return null;
  const complete=path.total===path.done;
  const finished=paths.filter(p=>p.total===p.done).length;
  const current=paths.indexOf(path);
  const go=path.next?.next;
  const memberIds=path.members.map(t=>t.id);
  const selected=atlas.get(context.selectedId);
  const lesson=atlas.lesson(context.lessonId);
  const viewed=atlas.events[step];
  const number=path.members.findIndex(t=>t===path.next)+1;
  function lab(id:string){
    const target=atlas.directory.slices.get(id)?.chapter?.lab;
    close();
    dispatch({type:'topic',id,pane:'simulation',...(target?{selectedId:'component.'+target.at}:{})});
    practice.choose(id);
  }
  return <section className="path-progress" aria-label="Path milestones">
    <div className="bar"><h3><Icon name="route" size={18}/>Path milestones</h3>
      <small>{finished} / {paths.length} paths complete</small></div>
    <div className="pp-picker">
      <button type="button" aria-label="Previous path" disabled={!current}
        onClick={()=>select(paths[current-1]?.title??'')}><Icon name="back" size={16}/></button>
      <select value={path.title} aria-label="Path to inspect" onChange={e=>select(e.currentTarget.value)}>
        {paths.map((p,i)=><option key={p.title} value={p.title}>{i+1}. {p.title}</option>)}
      </select>
      <button type="button" aria-label="Next path" disabled={current===paths.length-1}
        onClick={()=>select(paths[current+1]?.title??'')}><Icon name="next" size={16}/></button>
    </div>
    <div className="pp-panel">
      <div className="pp-heading">
        <div><small>{active===path?'Current path':'Path '+(current+1)}</small><h4>{path.title}</h4></div>
        <div className="pp-score"><strong>{path.done} / {path.total}</strong><span>checks</span></div>
      </div>
      <ol aria-label="Topics in this path">
        {path.members.map((topic,i)=>{
          const full=topic.done===topic.total;
          const lesson=topic.next??atlas.directory.slices.get(topic.id)?.records.learningSteps[0];
          const code=!!study.practice?.[topic.id];
          const trace=!!study.traceGoals?.[topic.id];
          return <li key={topic.id} data-current={i===path.position} data-id={topic.id}>
            <button className="pp-topic" type="button" data-passed={full}
              aria-current={i===path.position?'step':undefined} disabled={!lesson} onClick={()=>lesson&&open(lesson.id)}>
              <span className="pp-step">{full?<Icon name="check" size={15}/>:i+1}</span>
              <span><b>{topic.label}</b><small>{topic.done} of {topic.total} checks · {full?'Review':topic.done?'Resume':'Start'}</small></span>
            </button>
            <button type="button" className="pp-action" data-passed={code}
              aria-label={'Code goal · '+topic.label+(code?' · met':'')} onClick={()=>lab(topic.id)}>
              <Icon name={code?'check':'code'} size={16}/><span>Code</span></button>
            <button type="button" className="pp-action" data-passed={trace}
              aria-label={'Recall trace · '+topic.label+(trace?' · recalled':'')} onClick={()=>rebuild(topic.id)}>
              <Icon name={trace?'check':'trace'} size={16}/><span>Trace</span></button>
          </li>;
        })}
      </ol>
      {go?<button type="button" className="pp-next" onClick={()=>open(go.id)}>
        <span><small>Up next · Topic {number}</small><b>{go.title}</b></span><Icon name="next" size={18}/>
      </button>:complete&&<div className="pp-won">
        <b><Icon name="check"/>All checks passed</b>
        {nextPath?<button type="button" onClick={()=>select(nextPath.title)}>View {nextPath.title}<Icon name="next" size={15}/></button>:
          <span>Every path is complete. Select a topic to review it.</span>}
      </div>}
    </div>
    <div className="pp-foot">
      <PathLibrary key={path.title} scope={{title:path.title,ids:memberIds}} exit={close}/>
      <GuideButton label="Path guide" selection={{title:path.title,ids:memberIds}}/>
    </div>
    {active===path&&<div className="pp-current">
      <small><b>Current position</b> · {atlas.label} · {atlas.example(context.exampleId).title}</small>
      <strong>{title(selected)}</strong>
      <small>Trace {step+1} / {atlas.events.length} · {viewed?.title}</small>
      <button type="button" className="text-link" onClick={()=>{
        close();
        dispatch({type:'navigate',route:'learn'});
        focusAfterOpen('lesson');
      }}><Icon name="book" size={16}/>Resume · {lesson.title}</button>
    </div>}
    <details className="pp-note"><summary>How the roadmap works</summary>
      <p>Choose a topic for its checks. Your first correct answer earns credit. Later mistakes go into review. Code goals and trace recall are separate.</p>
      <p>Up next starts at the current topic or at the start of the selected path. It looks for the first available check you haven’t passed, circling back to skipped topics. Resume keeps your current lesson, selection and trace position.</p>
    </details>
  </section>;
}
