import { useLayoutEffect, useRef, useState } from 'react';
import { curriculum } from '../../domain/learning.ts';
import { reviewSet, type ReviewItem, type ReviewScope } from '../../domain/review.ts';
import { Icon } from './Icon';
import { useBench } from './session';
import '../styles/review.css';

const outcomes={
  responsibility:'Component roles',sequence:'Sequence',boundary:'Boundaries',trust:'Evidence',
};
const options=[
  {id:'mixed',label:'Mixed review'},
  {id:'missed',label:'Missed checks'},
  {id:'path',label:'Current path'},
  {id:'earned',label:'Earned checks'},
] as const;

export function ReviewStart({begin,compact}:{begin(scope:ReviewScope):void;compact?:boolean}){
  const {atlas,state:{study}}=useBench();
  const all=Object.entries(study.attempts);
  const missed=all.some(([key,a])=>a.latest!==atlas.lesson(key).check.answer);
  const earned=all.some(([,a])=>a.demonstrated);
  const [value,select]=useState<ReviewScope>(missed?'missed':'mixed');
  const path=curriculum(atlas,study).active;
  return <section aria-label="Quick review" className="review-start">
    <div className="bar"><b><Icon name="check"/> Quick review</b><small>Up to 5 questions</small></div>
    {!compact&&<p>Missed questions come first, then new material and recall. Each answer updates your progress. Earlier credit is safe.</p>}
    <div className="actions">
      <select value={value} aria-label="Review set" onChange={e=>select(e.target.value as ReviewScope)}>
        {options.map(o=><option key={o.id} value={o.id}
          disabled={o.id==='missed'&&!missed||o.id==='earned'&&!earned}>{o.label}</option>)}
      </select>
      <button className="primary" type="button" onClick={()=>begin(value)}>Start review<Icon name="next" size={16}/></button>
    </div>
    {value==='path'?<small>{path?.title}</small>:compact&&<small>Answers update progress. Previous credit is safe.</small>}
  </section>;
}

interface Round {items:ReviewItem[];answers:number[];position:number}

export function Review({scope,open,end}:{scope:ReviewScope;open(id:string):void;end():void}){
  const {atlas,state,dispatch}=useBench();
  const [round,setRound]=useState<Round>(()=>({items:reviewSet(atlas,state.study,scope),answers:[],position:0}));
  const {items,answers,position}=round;
  const [choice,pick]=useState<number|null>(null);
  const ref=useRef<HTMLHeadingElement>(null);
  const feedback=useRef<HTMLDivElement>(null);
  const current=items[position];
  const complete=answers.length>position;
  const correct=items.filter((item,i)=>answers[i]===item.lesson.check.answer).length;
  const attempt=answers[position];
  function restart(next:ReviewItem[]){
    pick(null);
    setRound({items:next,position:0,answers:[]});
  }
  useLayoutEffect(()=>{
    const node=complete&&current?feedback.current:ref.current;
    node?.focus({preventScroll:true});
    if(complete)node?.scrollIntoView({block:'nearest'});
    else if(node){
      const dialog=node.closest('dialog');
      if(dialog)dialog.scrollTop=0;
    }
  },[complete,current]);

  if(!current)return <section className="review-set">
    <h3 ref={ref} tabIndex={-1}>{items.length?'Review complete':'No eligible questions'}</h3>
    {!!items.length&&<>
      <div className="progress-brief"><strong>{correct} / {items.length}</strong>
        <div>Correct this round<progress value={correct} max={items.length} aria-label="This round"/>
          <small>{correct===items.length?'All correct.':`${items.length-correct} to try again.`} Previous credit is safe.</small>
        </div>
      </div>
      <ol className="review-recap">{items.map(({lesson,label},i)=>{
        const ok=answers[i]===lesson.check.answer;
        return <li key={lesson.id}>
          <button type="button" onClick={()=>open(lesson.id)}>
            <span><small>{label}</small>{lesson.title}</span><strong className={ok?'positive':'warning'}>{ok?'Correct':'Review'}</strong>
          </button>
        </li>;
      })}</ol>
      {correct<items.length&&<button type="button" className="primary"
        onClick={()=>restart(items.filter((item,i)=>answers[i]!==item.lesson.check.answer).map(item=>({...item,reason:'Retry'})))}>
        Retry missed questions</button>}
    </>}
    <div className="actions">
      <button type="button" onClick={()=>restart(reviewSet(atlas,state.study,'mixed'))}>New mixed set</button>
      <button type="button" onClick={end}>Finish review</button>
    </div>
  </section>;
  const {lesson,label,reason}=current;
  const {check}=lesson;
  const evidence=atlas.get(check.claimId);
  const right=attempt===check.answer;
  return <section className="review-set" aria-label="Quick review">
    <div className="bar"><small>Question {position+1} of {items.length}</small><small>{reason} · {outcomes[check.outcome]}</small></div>
    <div className="review-indicators" aria-hidden="true">{items.map((row,i)=><i key={row.lesson.id}
      data-state={i>=answers.length?i===position?'now':'pending':answers[i]===row.lesson.check.answer?'correct':'incorrect'}/>)}</div>
    <h3 tabIndex={-1} ref={ref}>{label} · {lesson.title}</h3>
    <fieldset key={lesson.id} disabled={complete}>
      <legend>{check.prompt}</legend>
      {check.choices.map((text,i)=><label key={text} data-chosen={choice===i}
        data-right={complete&&check.answer===i}>
        <input type="radio" name="quick-check" checked={choice===i} onChange={()=>pick(i)}/>
        <span>{text}</span>
      </label>)}
    </fieldset>
    {attempt===undefined ?
      <button type="button" className="primary" disabled={choice===null} onClick={()=>{
        if(choice===null||complete)return;
        dispatch({type:'review',id:lesson.id,index:choice});
        setRound({...round,answers:[...answers,choice]});
      }}>Check answer</button> :
      <>
        <div className="review-feedback" tabIndex={-1} ref={feedback} role="status">
          <strong className={right?'positive':'warning'}>{right?'Correct':'Review this answer'}</strong>
          {!right&&<p>Correct choice · {check.choices[check.answer]}</p>}
          <p>{check.rationale}</p>
          {!right&&state.study.attempts[lesson.id]?.demonstrated&&<small>Your earlier correct answer still counts.</small>}
        </div>
        {evidence.kind==='claim'&&<details key={lesson.id}>
          <summary>Why this answer</summary>
          <p>{evidence.statement}</p>
          <small>{evidence.applicability.scenario}</small>
          {evidence.sourceIds.map(id=>{
            const source=atlas.get(id);
            return source.kind==='source'?<a key={id} href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
              {source.title}<Icon name="source" size={16}/>
            </a>:null;
          })}
        </details>}
        <button type="button" className="primary" onClick={()=>{
          setRound({...round,position:position+1});pick(null);
        }}>{position===items.length-1?'See results':'Next question'}<Icon name="next"/></button>
      </>}
    <div className="actions">
      <button type="button" onClick={()=>open(lesson.id)}>Open lesson</button>
      <button type="button" onClick={end}>End review</button>
    </div>
    <small>Each submitted answer updates your progress. Ending here keeps those answers.</small>
  </section>;
}
