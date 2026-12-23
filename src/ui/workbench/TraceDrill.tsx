import { focusNextFrame } from './focus';
import { useLayoutEffect, useRef, useState } from 'react';
import { advanceDrill, guess, recalled, retryDrill, startDrill, traceCard, type Drill } from '../../domain/trace-drill.ts';
import { Icon } from './Icon';
import { Machine } from './Machine';
import { BreakableName } from './BreakableName';
import { layerLabels, symbols } from './labels';
import { ProgressSave } from './ProgressSave';
import { useBench } from './session';
import '../styles/trace-drill.css';

export default function TraceDrill({watch,lesson}:{watch(index:number):void;lesson():void}){
  const {atlas,state,dispatch}=useBench();
  const [practice,set]=useState(()=>startDrill(atlas));
  const {turn,round,steps,mistakes,clue,solved,mastery}=practice;
  const index=steps[turn];
  const card=index===undefined?null:traceCard(atlas,index,round);
  const goal=!!state.study.traceGoals?.[atlas.workflow.id];
  const score=Object.keys(mastery).length,total=atlas.events.length-1;
  const prompt=useRef<HTMLHeadingElement>(null),forward=useRef<HTMLButtonElement>(null);
  const first=useRef<HTMLDivElement>(null);
  const last=mistakes.at(-1);
  const missed=last?atlas.node(last):undefined;

  useLayoutEffect(()=>{
    const dialog=first.current?.closest('dialog');
    function focusStage(){
      if(first.current?.dataset.stage!==round+'.'+turn)return;
      if(solved){
        forward.current?.focus({preventScroll:true});
        forward.current?.scrollIntoView({block:'nearest'});
      }else{
        prompt.current?.focus({preventScroll:true});
        if(dialog)dialog.scrollTop=0;
      }
    }
    // Move focus with the new prompt. Waiting a frame between answers can
    // take focus back from the learner's next choice mid-keystroke.
    if(dialog?.open){focusStage();return;}
    return focusNextFrame(()=>{
      if(dialog?.open&&!first.current?.contains(document.activeElement))focusStage();
    });
  },[solved,round,turn]);

  function pick(id:string){
    const next=guess(atlas,practice,id);
    if(next===practice)return;
    set(next);
    if(next.solved&&recalled(atlas,next.mastery)){
      dispatch({type:'trace-goal',id:atlas.workflow.id,mastery:next.mastery});
    }
  }
  function advance(next:Drill){
    set(next);
    const step=next.steps[next.turn];
    if(step!==undefined)dispatch({type:'step',index:step,reveal:true});
    else dispatch({type:'step',index:total,reveal:true});
  }
  return <div className="drill" data-stage={round+'.'+turn} data-solved={solved} ref={first}>
    <div className="drill-name">
      <b><Icon name="trace" size={17}/>{atlas.label}</b>
      <small>{goal&&<Icon name="check" size={16}/>}{goal?'Goal met · ':''}{score} of {total} recalled this time</small>
    </div>
    <div className="drill-strip" aria-hidden="true">{atlas.events.slice(1).map((e,i)=><span key={e.id}
      data-place={mastery[i]?'recalled':i===index?'here':steps.indexOf(i)<turn?'again':'pending'}/>)}</div>
    {card&&index!==undefined?<section aria-label="Trace practice">
      <div className="drill-turn">
        <small>Link {index+1} of {total} {steps.length<total?' · Retry '+(turn+1)+' of '+steps.length:''}</small>
        <span>Teaching sequence · Simulation only</span>
      </div>
      <h3 ref={prompt} tabIndex={-1}>
        <span className="sr">{card.source.shortTitle}. </span>{card.edge.label}
        <span>Which component comes next?</span>
      </h3>
      <div className="drill-branch" data-skip-motion={state.discrete}>
        <div className="drill-machine" data-layer={card.source.layer}>
          <Machine type={card.source.componentType} glyph={symbols[card.source.componentType]}/>
          <div><b><BreakableName name={card.source.shortTitle}/></b><small>{layerLabels[card.source.layer][0]}</small></div>
        </div>
        <svg className="drill-fork" aria-hidden="true" viewBox="0 0 150 400" preserveAspectRatio="none">
          {card.choices.map((n,i)=>{
            const correct=solved&&n.id===card.target.id;
            const line='M0 200 C70 200 72 '+(50+100*i)+' 150 '+(50+100*i);
            return <g key={n.id} data-layer={n.layer} data-picked={correct} data-tried={mistakes.includes(n.id)}>
              <path d={line}/>
              {correct&&<path className="drill-packet" d={line} pathLength="100"/>}
            </g>;
          })}
        </svg>
        <fieldset className="drill-picks" aria-label="Choose the next component">
          {card.choices.map((n,i)=>{
            const correct=solved&&n.id===card.target.id,tried=mistakes.includes(n.id);
            return <button type="button" key={n.id} data-layer={n.layer}
              data-picked={correct} data-tried={tried} data-answer={n.id}
              aria-disabled={solved||tried} aria-label={n.shortTitle+(correct?' · Correct':tried?' · Try another':'')}
              onClick={()=>pick(n.id)}>
              <span>{correct?<Icon name="check" size={16}/>:tried?<Icon name="close" size={16}/>:String.fromCharCode(65+i)}</span>
              <Icon name={symbols[n.componentType]} size={21}/>
              <b><BreakableName name={n.shortTitle}/></b>
              <small>{layerLabels[n.layer][0]}</small>
            </button>;
          })}
        </fieldset>
      </div>
      <div className="drill-reply" role="status" aria-atomic="true">
        {solved?<><b><Icon name="check" size={16}/>{card.target.shortTitle} · {mastery[index]?'Recalled':'Retry later'}</b>
          <p>{card.event.summary}</p></>:<>
          {missed&&<p><strong>{missed.shortTitle} · Try another.</strong> {missed.responsibility}</p>}
          {clue&&<p><b>Clue</b> {card.target.responsibility}</p>}
          {!missed&&!clue&&<p>Choose the next stop in this reference trace. You can retry any link that needed a clue or a second guess.</p>}
        </>}
      </div>
      <div className="drill-tools">
        <button type="button" onClick={()=>watch(index)}><Icon name="play" size={16}/>Exit to timeline</button>
        {solved?<button type="button" className="primary" ref={forward}
          onClick={()=>advance(advanceDrill(practice))}>
          {turn<steps.length-1?'Next link':'See results'}<Icon name="arrow" size={16}/>
        </button>:<button type="button" aria-disabled={clue} onClick={()=>{if(!clue)set({...practice,clue:true});}}>
          <Icon name="help" size={16}/>{clue?'Clue shown':'Show clue'}</button>}
      </div>
      {solved&&<details className="drill-proof" key={card.event.id}>
        <summary>Step evidence ({card.event.sourceIds.length})</summary>
        <p>{card.edge.condition}</p>
        {card.event.sourceIds.map(id=>{
          const source=atlas.get(id);
          return source.kind==='source'?<a key={id} href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <span>{source.title}<small>{source.locator}</small></span><Icon name="arrow" size={16}/>
          </a>:null;
        })}
      </details>}
    </section>:<section className="drill-results">
      <h3 ref={prompt} tabIndex={-1}>{score===total?'You recalled every connection':total-score===1?'One link to practice':(total-score)+' links to practice'}</h3>
      <p>{score===total?'You identified each next component independently. Your trace goal is complete.':
        'Retry only the links that needed help. Each one has a new choice order. Previously earned goals stay complete.'}</p>
      {score===total&&<ProgressSave/>}
      <div className="drill-tools">
        {score===total?<button className="primary" type="button" onClick={lesson}><Icon name="check" size={16}/>Knowledge check</button>:
          <button className="primary" type="button" onClick={()=>advance(retryDrill(practice))}><Icon name="reset" size={16}/>Retry missed links</button>}
        <button type="button" onClick={()=>advance(startDrill(atlas,round+1))}>Restart trace</button>
      </div>
      <h4>Review in the timeline</h4>
      <ol>{atlas.events.slice(1).map((event,i)=>{
        const prior=atlas.events[i];
        if(!prior)return null;
        return <li key={event.id}><button type="button" onClick={()=>watch(i)}>
          <small>{i+1}</small>
          <span>{atlas.node(prior.componentId).shortTitle} → {atlas.node(event.componentId).shortTitle}</span>
          <b>{mastery[i]?'Recalled':'Retry'}</b>
        </button></li>;
      })}</ol>
      <p>Only completed goals are saved. Your choices and clues stay in this round.</p>
    </section>}
  </div>;
}
