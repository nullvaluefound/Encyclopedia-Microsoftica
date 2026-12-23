import {useContext,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {investigate,investigationOptions,matchInvestigations,type Investigation,type InvestigationGoal,type InvestigationFilter} from '../../domain/investigations.ts';
import {experiments} from '../../domain/experiments.ts';
import {ActivityLink} from './ActivityLink';
import {Prediction} from './Prediction';
import {PracticeTarget} from './CodeGuide';
import {usePages} from './CoursePages';
import {Experiments,symbols} from './ExperimentButton';
import {GuideButton} from './GuideButton';
import {Icon,type Glyph} from './Icon';
import {InvestigationAccess} from './InvestigationButton';
import {ListingBrowser} from './ListingButton';
import {OfficeTarget} from './OfficeButton';
import {Programs} from './ProgramButton';
import {StoryTarget} from './RelatedStories';
import {focusAfterOpen,focusNextFrame} from './focus';
import {useBench} from './session';
import '../styles/investigations.css';

const labels={practice:'Input',lesson:'Quiz',program:'Lab',trace:'Recall',transfer:'Apply'} as const;
const icons={practice:'code',trace:'route',lesson:'book',program:'terminal',transfer:'swap'} as const satisfies Record<InvestigationGoal['kind'],Glyph>;
const actions={practice:'Open practice',lesson:'Open questions',program:'Open program',trace:'Recall steps',transfer:'Practice comparison'} as const;
const filters={all:'All questions',active:'In progress',done:'Goals met',program:'With program',review:'Needs review'} as const;
type Props={id:string;pin(id:string):void;choose(id:string):void;close():void;rebuild(id:string):void};

function Counts({plan}:{plan:Investigation}){
  return <span className="inv-count" data-met={!plan.current}>
    <span>{plan.done} / {plan.total} goals</span>
    <progress aria-label={'Goals for '+plan.topic.label} value={plan.done} max={plan.total}/>
  </span>;
}

function Choose({plan,choose,back}:{plan:Investigation;choose(id:string):void;back():void}){
  const {state,atlas}=useBench();
  const [query,search]=useState('');
  const [filter,select]=useState<InvestigationFilter>('all');
  const input=useRef<HTMLInputElement>(null);
  const pinned=useContext(InvestigationAccess)?.pin;
  const list=useMemo(()=>[...atlas.directory.slices.keys()].flatMap(id=>{
    const entry=investigate(atlas.directory,state.study,id);
    return entry?[entry]:[];
  }).sort((a,b)=>a.topic.label.localeCompare(b.topic.label,'en')),[atlas.directory,state.study]);
  const result=matchInvestigations(list,query,filter);
  const pages=usePages(result,7,'investigations',filter+' '+query,result.findIndex(p=>p.id===plan.id));
  useLayoutEffect(()=>{
    const el=input.current;
    const dialog=el?.closest('dialog');
    if(dialog)dialog.scrollTop=0;
    el?.focus({preventScroll:true});
  },[]);
  return <div className="inv-find">
    <div className="bar"><button type="button" onClick={back}><Icon name="back" size={16}/>Back to question</button>
      <small role="status">{result.length} of {list.length} investigations</small></div>
    <div className="inv-filters">
      <input type="search" ref={input} autoComplete="off" maxLength={108} placeholder="Find a question, topic or API…"
        aria-label="Find an investigation" value={query} onChange={e=>search(e.currentTarget.value)}/>
      <select aria-label="Show investigations" value={filter} onChange={e=>select(e.currentTarget.value as InvestigationFilter)}>
        {Object.entries(filters).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select>
    </div>
    <small>Each goal carries over from its topic. A completed practice can count in more than one investigation.</small>
    {pages.top}
    {!result.length&&<div><p>No matching questions. Try a broader search or a different filter.</p>
      <button type="button" onClick={()=>{search('');select('all');input.current?.focus();}}>Show all investigations</button></div>}
    <ol start={pages.start+1}>{pages.page.map(p=><li key={p.id}>
      <button type="button" data-question={p.key} aria-current={plan.id===p.id?'true':undefined} onClick={()=>choose(p.id)}>
        <span><small>{p.id===pinned?'Pinned · ':''}{p.topic.label} · {p.topic.call}</small>
          <b>{p.article.question}</b>
          {!!p.review.length&&<small className="warning">Review {p.review.length===1?'one answer':p.review.length+' answers'}</small>}
        </span><Counts plan={p}/><Icon name="next" size={16}/>
      </button>
    </li>)}</ol>
    {pages.bottom}
  </div>;
}

function departure(){
  // Close the current native dialog before the next one records its return target.
  document.querySelector<HTMLDialogElement>('#top dialog[open]')?.close();
}

export default function Investigations({id,pin,choose,close,rebuild}:Props){
  const {atlas,state,dispatch,current}=useBench();
  const access=useContext(InvestigationAccess);
  const practice=useContext(PracticeTarget);
  const program=useContext(Programs);
  const listing=useContext(ListingBrowser);
  const experiment=useContext(Experiments);
  const office=useContext(OfficeTarget);
  const scene=useContext(StoryTarget);
  const [finding,browse]=useState(false);
  const opener=useRef<HTMLButtonElement>(null);
  const title=useRef<HTMLHeadingElement>(null);
  const previous=useRef(id);
  const plan=investigate(atlas.directory,state.study,id);
  const links=plan&&investigationOptions(atlas.directory,plan);
  useLayoutEffect(()=>{
    if(previous.current===id)return;
    previous.current=id;
    const head=title.current;
    const dialog=head?.closest('dialog');
    if(dialog)dialog.scrollTop=0;
    head?.focus({preventScroll:true});
  },[id]);
  if(!plan||!links)return <p role="alert">This question is unavailable in the open catalog. Choose another topic in Guided labs.</p>;
  const {article,key,topic,lesson,other,lessons,passed,review,goals}=plan;
  if(finding)return <Choose plan={plan}
    back={()=>{browse(false);focusNextFrame(()=>opener.current?.focus());}}
    choose={target=>{browse(false);choose(target);if(id===target)focusNextFrame(()=>opener.current?.focus());}}/>;
  const pinned=access?.pin===id;
  const language=atlas.example(current.exampleId).language;
  function leave(){
    pin(id);
    departure();
    close();
  }
  function visit(route:'article'|'api'|'explore',compare=false){
    const dest=compare?other:topic;
    leave();
    dispatch({type:'topic',id:dest.id,route,pane:'architecture',...(route==='api'?{selectedId:dest.anchor}:{})});
    focusAfterOpen(route==='explore'?'map':route);
  }
  function open(goal:InvestigationGoal){
    leave();
    switch(goal.kind){
      case 'practice':case 'transfer':{
        const dest=goal.kind==='practice'?topic:other;
        dispatch({type:'topic',id:dest.id,selectedId:dest.anchor,pane:'simulation'});
        practice.choose(dest.id);
        break;
      }
      case 'lesson':
        dispatch({type:'lesson',id:lesson.id});focusAfterOpen('lesson');break;
      case 'program':program?.(key,undefined,language);break;
      case 'trace':rebuild(goal.topic);break;
    }
  }
  function jump(index:number){
    const row=document.querySelector<HTMLElement>('.investigation [data-goal-index="'+index+'"]');
    row?.focus({preventScroll:true});
    row?.scrollIntoView({block:'nearest'});
  }
  const related=links.experiment.length+links.story.length+links.office.length+Number(!!links.listing);
  return <section className="investigation" data-investigation={key} aria-labelledby="inv-title">
    <ActivityLink to={{type:'investigate',id:key}}/>
    <div className="inv-tools">
      <button type="button" ref={opener} onClick={()=>browse(true)}><Icon name="search" size={16}/>Find a question</button>
      <button type="button" onClick={()=>pin(pinned?'':id)} aria-pressed={pinned}
        title={pinned?'Remove the workbench shortcut. Keep all goals.':'Keep a shortcut on the workbench for this tab.'}>
        <Icon name="compass" size={16}/>{pinned?'Unpin':'Pin question'}</button>
      <GuideButton selection={{title:article.question,ids:[id,other.id]}}/>
    </div>
    <div className="inv-lead">
      <div><small>{topic.label} · {topic.call}</small><h3 id="inv-title" tabIndex={-1} ref={title}>{article.question}</h3></div>
      <Counts plan={plan}/>
    </div>
    <ol className="inv-strip" aria-label="Jump to goal">
      {goals.map((g,i)=><li key={g.kind}>
        <button type="button" data-done={g.done} aria-current={g===plan.current?'step':undefined}
          aria-label={'Go to goal '+(i+1)+' · '+g.title+(g.done?' · met':'')}
          onClick={()=>jump(i)}>{g.done?<Icon name="check" size={17}/>:<b>{i+1}</b>}<span>{labels[g.kind]}</span></button>
      </li>)}
    </ol>
    <div className="inv-message" role="status">
      {!plan.current&&<b>All goals met. </b>}
      {pinned?'Use the compass beside the map title to return after each task.':
       'Opening a task pins this question beside the map title for this tab. Return with the compass.'}
      {access?.pin&&!pinned&&' This will replace the previous shortcut.'}
    </div>
    <div className="inv-layout">
      <div className="inv-path">
        <div className="inv-prompt">
          <h4>Make a prediction</h4>
          <p>{article.experiment}</p>
          <div className="actions">
            <Prediction id={plan.id} leave={leave}/>
            <button type="button" onClick={()=>visit('article')}><Icon name="book" size={15}/>Article &amp; diagram</button>
            <button type="button" onClick={()=>visit('explore')}><Icon name="diagram" size={15}/>Map</button>
            <button type="button" onClick={()=>visit('api')}><Icon name="code" size={15}/>Call guide</button>
          </div>
        </div>
        <ol className="inv-goals" aria-label="Investigation goals">
          {goals.map((g,i)=><li key={g.kind} data-goal={g.kind} data-done={g.done}
            data-next={g===plan.current} data-goal-index={i} tabIndex={-1}>
            <div className="inv-marker" aria-hidden="true">{g.done?<Icon name="check" size={17}/>:i+1}</div>
            <div className="inv-detail">
              <small>{g.done?'Goal met':g===plan.current?'Suggested next':'Goal '+(i+1)} · {g.kind==='transfer'?other.call:labels[g.kind]}</small>
              <h4>{g.title}</h4>
              {g.kind==='transfer'&&<p>{article.bridge}</p>}
              {g.kind==='lesson'&&<small>{passed} of {lessons.length} checks passed{review.length?' · '+review.length+' to review':''}</small>}
              <p>{g.prompt}</p>
              <div className="actions">
                <button type="button" className={g===plan.current?'primary':''} onClick={()=>open(g)}>
                  <Icon name={icons[g.kind]} size={16}/>{actions[g.kind]}
                </button>
                {g.kind==='transfer'&&<button type="button" onClick={()=>visit('article',true)}>Read {other.label}</button>}
              </div>
            </div>
          </li>)}
        </ol>
      </div>
      <aside className="inv-extras" aria-label="Further evidence and activities">
        {!!related&&<div className="inv-links">
          <h4>See it in context</h4>
          {links.experiment.map(name=><button type="button" key={name} onClick={()=>{leave();experiment?.(name);}}>
            <Icon name={symbols[name]}/><span><small>Experiment</small>{experiments[name].title}</span>
          </button>)}
          {links.story.map(link=><button type="button" key={link.id} onClick={()=>{leave();scene?.(link.id,link.place);}}>
            <Icon name="stories"/><span><small>{link.name}</small>{link.heading}</span>
          </button>)}
          {links.office.map(link=><button type="button" key={link.place.id+link.place.variant} onClick={()=>{leave();office?.(link.place);}}>
            <Icon name="network"/><span><small>{link.name} · {link.variant}</small>{link.heading}</span>
          </button>)}
          {links.listing&&<button type="button" onClick={()=>{leave();listing?.({id,language});}}>
            <Icon name="terminal"/><span><small>Complete example</small>{links.listing.title}</span>
          </button>}
        </div>}
        <div className="inv-review">
          <h4>How goals work</h4>
          <p>Practice uses <b>Simulate and check</b>. Recall each connection in the trace. Answer every question in the topic.</p>
          {plan.program&&<p>Use <b>Simulate program</b> on a draft that meets the program goal.</p>}
          <p>The last goal uses a second topic. Compare the two examples and their assumptions.</p>
          <p>Earlier credit counts. A missed retry marks a question for review and keeps the credit you earned. Opening a page earns none.</p>
          <p>Use the local edition or export your learning state to keep results. The pin lasts only in this tab.</p>
        </div>
        <details>
          <summary>Check your prediction</summary>
          <p>{article.answer}</p>
          <button type="button" onClick={()=>visit('article')}>Read the evidence<Icon name="next" size={16}/></button>
        </details>
      </aside>
    </div>
  </section>;
}
