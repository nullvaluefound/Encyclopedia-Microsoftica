import {ActivityLink} from './ActivityLink';
import { useContext, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { atlasFor,type Atlas } from '../../domain/atlas.ts';
import type { Story } from '../../domain/content/catalog-schema.ts';
import { advance,chooseEnding,firstScene,stage,sceneId,storyEventId,type Position,type StoryPlaces } from '../../domain/stories.ts';
import { labPreset } from '../../application/workbench.ts';
import type {WorkbenchTarget} from './focus';
import { Artifacts } from './Dossier';
import { Icon } from './Icon';
import { layerLabels,symbols } from './labels';
import { StoryArt,StoryLens } from './StoryArt';
import {sceneProgram,storyResults} from '../../domain/story-finder.ts';
import { Programs } from './ProgramButton';
import {Machine} from './Machine';
import { ProgressSave } from './ProgressSave';
import { useBench } from './session';
import '../styles/stories.css';

type Props={
  id:string;select(id:string):void;places:StoryPlaces;move(id:string,position:Position):void;close(target:WorkbenchTarget):void;
};

function Check({path}:{path:Atlas}){
  const {state,dispatch}=useBench();
  const {check,id}=path.entry;
  const [chosen,choose]=useState<number|null>(null);
  const [answer,submit]=useState<number|null>(null);
  const right=answer===check.answer;
  const firstAnswer=useRef<HTMLInputElement>(null);
  useLayoutEffect(()=>{
    if(answer!==null)return;
    const target=firstAnswer.current;
    target?.focus({preventScroll:true});
    target?.closest('section')?.scrollIntoView({block:'nearest'});
  },[answer]);
  return <section className="story-question" aria-label="Story question">
    <fieldset disabled={answer!==null}>
      <legend>{check.prompt}</legend>
      {check.choices.map((option,i)=><label key={option} data-correct={answer!==null&&i===check.answer}>
        <input type="radio" ref={i===0?firstAnswer:undefined} name="story-check" checked={chosen===i} onChange={()=>choose(i)}/>{option}
      </label>)}
    </fieldset>
    <button type="button" className="primary" disabled={chosen===null} onClick={()=>{
      if(answer!==null){submit(null);choose(null);return;}
      if(chosen===null)return;
      dispatch({type:'review',id,index:chosen});
      submit(chosen);
    }}>{answer===null?'Check answer':'Try again'}</button>
    {answer!==null?<div role="status" className="story-feedback">
      <b className={right?'positive':'warning'}>{right?'Correct':'Review the answer'}</b>
      {!right&&<p>{check.choices[check.answer]}</p>}
      <p>{check.rationale}</p>
      <ProgressSave/>
    </div>:<small>{state.study.attempts[id]?.demonstrated?'Already passed · retrying keeps your credit.':'This check counts toward your progress in '+path.label+'.'}</small>}
  </section>;
}

function Player({story,place,go,back,close}:{story:Story;place:Position;go(p:Position):void;back():void;close:Props['close']}){
  const {atlas,state,env,dispatch}=useBench();
  const {index,choice}=place;
  const {steps,current,fork,selecting,final}=stage(story,place);
  const path=atlasFor(atlas,'workflow.'+current.topic);
  const event=path.event(storyEventId(current));
  const node=path.node(event.componentId);
  const openProgram=useContext(Programs);
  const exercise=sceneProgram(atlas.directory,current);
  const preset=current.preset?labPreset(path,state,current.preset):undefined;
  const [choosing,confirm]=useState(false);
  const keep=useRef<HTMLButtonElement>(null);
  const opener=useRef<HTMLButtonElement>(null);
  useLayoutEffect(()=>{
    if(!choosing||!keep.current)return;
    const button=keep.current;
    button.closest('.story-replace')?.scrollIntoView({block:'center'});
    button.focus();
  },[choosing]);
  const [playing,play]=useState(false);
  const [speed,pace]=useState(1);
  const [quiz,ask]=useState(false);
  const [details,expand]=useState(false);
  const controls=useRef<HTMLFieldSetElement>(null);
  const focusPlayback=useRef(false);
  const first=useRef<HTMLButtonElement>(null);
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const running=playing&&!manual&&!final&&!selecting;
  const delay=11000/speed;
  const onPath=choice!==null&&index>fork;
  const latest=useRef(go);
  useEffect(()=>{latest.current=go;},[go]);
  useEffect(()=>{
    const dialog=first.current?.closest('dialog');
    // A direct visit may already have moved focus into the activity
    // link before this lazy player finishes its opening effects.
    const current=document.activeElement;
    if(dialog?.open&&(!current||!dialog.contains(current)||current===dialog||current.matches('button[aria-label=Close]'))){
      dialog.scrollTop=0;
      first.current?.focus({preventScroll:true});
    }
    const hidden=()=>{if(document.hidden)play(false);};
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[]);
  useEffect(()=>{
    if(!running||document.hidden){if(playing)play(false);return;}
    return env.later(()=>latest.current(advance(story,place)),delay);
  },[running,playing,delay,place,story,env]);
  // Complete a manual step in its own commit. A deferred frame can land
  // after the next keystroke and steal focus from a choice or answer.
  useLayoutEffect(()=>{
    if(!focusPlayback.current)return;
    focusPlayback.current=false;
    const target=controls.current;
    if(!target)return;
    const dialog=target.closest('dialog');
    if(dialog)dialog.scrollTop=0;
    target.focus({preventScroll:true});
    if(target.getBoundingClientRect().bottom>window.innerHeight)
      target.scrollIntoView({block:'nearest'});
  });
  function move(p:Position,focus=false){
    if(p.index<0||p.index>=(story.start.length+(p.choice===null?0:story.paths[p.choice].steps.length)))return;
    focusPlayback.current=focus;
    play(false);ask(false);expand(false);confirm(false);go(p);
  }
  function launch(where:'article'|'simulation'|'architecture'|'sources'|'trace'){
    close(where==='architecture'?'map':where==='sources'?'context':where==='simulation'?'editor':where);
    dispatch({type:'topic',id:path.workflow.id,
      pane:where==='article'?'architecture':where==='sources'?'context':where,
      tab:where==='sources'?'Sources':'Overview',route:where==='article'?'article':'explore',
      selectedId:where==='simulation'?path.labAnchor:event.id});
  }
  function openLab(replace=false){
    if(!preset){launch('simulation');return;}
    if(preset.conflict&&!replace){
      play(false);confirm(true);return;
    }
    close('editor');
    dispatch({type:'lab-preset',id:path.workflow.id,label:preset.label,replace});
  }
  const count=choice===null?story.start.length:steps.length;
  const progress=choice===null?'':story.paths[choice].name;
  function navigate(e:React.KeyboardEvent){
    if(e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.nativeEvent.isComposing||
      (e.target as HTMLElement).closest('select,input,textarea,[contenteditable]'))return;
    if(e.key!=='ArrowLeft'&&e.key!=='ArrowRight')return;
    e.preventDefault();
    if(e.key==='ArrowLeft')move({index:index-1,choice},true);
    else if(selecting)controls.current?.parentElement?.querySelector<HTMLButtonElement>('.story-options button')?.focus();
    else if(!final)move(advance(story,place),true);
  }
  function stop(i:number){
    const step=steps[i];
    if(!step)return null;
    const saved=state.study.artifacts[sceneId(story,step)];
    const next=atlasFor(atlas,'workflow.'+step.topic);
    const who=next.node(next.event(storyEventId(step)).componentId);
    return <button type="button" key={i} data-layer={who.layer} className="story-stop"
      aria-current={i===index?'step':undefined} onClick={()=>move({index:i,choice},true)}>
      <b>{i+1}</b><span>{step.label}</span>{saved?
        <span className="story-pin"><Icon name={saved.bookmark?'bookmark':'note'} size={15}/>
          <span className="sr">{saved.bookmark?'Bookmarked':'Has a note'}</span></span>:
        <Icon name={symbols[who.componentType]} size={16}/>}

    </button>;
  }
  const choose=<fieldset className="story-options" data-asking={selecting}>
    <legend>{story.decision}</legend>
    {story.paths.map((p,b)=><button type="button" key={p.name} aria-pressed={choice===b}
      onClick={()=>move(chooseEnding(story,b===0?0:1),true)}><span>{b?'B':'A'}</span>{p.name}</button>)}
  </fieldset>;
  return <section aria-label={story.title} className="story-player" data-playing={running} data-manual={manual} onKeyDown={navigate}>
      <ActivityLink to={{type:'story',scene:sceneId(story,current)}} pause={()=>play(false)}/>
    <div className="story-identity">
      <button ref={first} type="button" className="text-link" onClick={back}><Icon name="back" size={15}/>All stories</button>
      <h3>{story.title}</h3><small>← → Move between steps</small>
    </div>
    <div className="story-deck">
      <div className="story-main">
        <fieldset className="story-controls" tabIndex={-1} aria-label="Story playback" ref={controls}>
          <button type="button" className="primary" aria-disabled={manual||selecting} onClick={()=>{
            if(manual||selecting)return;
            if(final)move(firstScene);
            expand(false);ask(false);confirm(false);play(!running);
          }}><Icon name={running?'pause':'play'} size={15}/>{running?'Pause':final?'Replay':'Play'}</button>
          <button type="button" aria-label="Previous story step" aria-keyshortcuts="ArrowLeft" title="Previous step (←)" aria-disabled={index===0} onClick={()=>move({index:index-1,choice})}><Icon name="back" size={16}/></button>
          <button type="button" aria-label="Next story step" aria-keyshortcuts="ArrowRight" title="Next step (→)" aria-disabled={selecting||final} onClick={()=>{if(!selecting&&!final)move(advance(story,place));}}><Icon name="next" size={16}/></button>
          <select aria-label="Story playback speed" value={speed} disabled={manual} onChange={e=>pace(Number(e.target.value))}>
            {[0.5,1,1.5,2].map(s=><option value={s} key={s}>{s}×</option>)}
          </select>
          <button type="button" title="Restart story" aria-label="Restart story" onClick={()=>move(firstScene)}><Icon name="reset" size={15}/></button>
          <small>{manual?'Manual steps':selecting?'Choose a path':final?'Last step':choice===null?'Before the choice':onPath?'Path '+(choice===0?'A':'B'):'Introduction'}</small>
        </fieldset>
        <div className="story-canvas" data-layer={node.layer}>
          <div className="story-visual" key={event.id}>
            <StoryArt story={story} position={place}/>
            <StoryLens story={story} position={place}/>
            <Machine type={node.componentType} glyph={symbols[node.componentType]}/>
          </div>
          <div className="story-ticks" aria-hidden="true">
            {steps.map((step,i)=><i key={storyEventId(step)} data-past={i<=index}>
              {i===index&&running&&<span key={speed} style={{'--story-time':delay+'ms'} as CSSProperties}/>}</i>)}
          </div>
          <div className="story-caption" aria-live="polite" aria-atomic="true">
            <div><small>{choice===null?'Step '+(index+1):index+1+' / '+count} · {layerLabels[node.layer][0]}</small>
              <b><Icon name={symbols[node.componentType]} size={16}/>{node.shortTitle}</b></div>
            <h3>{current.label}</h3>
            {onPath&&<span className="story-branch">{choice===0?'A':'B'} · {progress}</span>}
            <p>{current.body}</p>
            {selecting&&<span className="sr">Choose a path. {story.decision}</span>}
          </div>
        </div>
        {selecting&&choose}
        {final&&<div className="story-finish">
          <button type="button" aria-expanded={quiz} className={quiz?'':'primary'} onClick={()=>ask(!quiz)}>
            <Icon name="check" size={16}/>{quiz?'Close question':'Try the question'}</button>
          <button type="button" onClick={()=>move(chooseEnding(story,choice===0?1:0),true)}>
            <Icon name="swap" size={16}/>Other path</button>
          {quiz&&<Check path={path}/>}
        </div>}
        <div className="story-inspect">
          <div className="story-topline"><b>{path.label}</b>
            <button type="button" className="text-link" aria-expanded={details} onClick={()=>{play(false);expand(!details);}}>
              <Icon name="info" size={16}/>Step evidence</button></div>
          {details&&<div className="story-basis">
            <b>{event.title}</b><p>{event.summary}</p>
            <small>{event.applicability.conditions.join(' ')}</small>
            <button type="button" onClick={()=>launch('sources')}>View sources ({event.sourceIds.length})<Icon name="source" size={14}/></button>
          </div>}
          <div className="story-tools">
            <button type="button" onClick={()=>launch('architecture')}><Icon name="layers" size={16}/>Map</button>
            <button type="button" onClick={()=>launch('trace')}><Icon name="trace" size={16}/>Trace</button>
            <button type="button" onClick={()=>launch('article')}><Icon name="book" size={16}/>Article</button>
            <button type="button" ref={opener} aria-expanded={preset?.conflict?choosing:undefined}
              onClick={()=>{if(choosing)confirm(false);else openLab();}}>
              <Icon name="code" size={16}/><span>Try {path.call}{preset?' · '+preset.label:''}</span>
            </button>
          </div>
          {exercise&&openProgram&&<button type="button" className="story-program text-link" aria-haspopup="dialog"
            onClick={()=>openProgram(exercise.program.id,exercise.call.op)}>
            <Icon name="sequence" size={16}/>
            <span>Multi-call lab · {exercise.program.title} · {exercise.call.name}</span>
            <Icon name="next" size={15}/>
          </button>}
          {choosing&&preset&&<fieldset className="story-replace">
            <legend>Keep your draft or load this example?</legend>
            <p>Loading {preset.label} replaces the draft and clears its current result in {path.label}.</p>
            <code>{preset.text}</code>
            <div>
              <button type="button" ref={keep} onClick={()=>launch('simulation')}>Open my draft</button>
              <button type="button" onClick={()=>openLab(true)}>Replace with {preset.label}</button>
              <button type="button" onClick={()=>{confirm(false);opener.current?.focus();}}>Cancel</button>
            </div>
          </fieldset>}
          <Artifacts key={event.id} id={sceneId(story,current)} pause={()=>play(false)}/>
          <small>Illustrated example · Reopen Stories to return here in this tab.</small>
        </div>
      </div>
      <nav className="story-side" aria-label="Story steps">
        <p>{story.premise}</p>
        {story.start.map((_,i)=>stop(i))}
        {!selecting&&choose}
        {choice!==null&&<div className="story-tail" data-active={onPath}>
          {story.paths[choice].steps.map((_,i)=>stop(fork+1+i))}
        </div>}
      </nav>
    </div>
  </section>;
}

export default function Stories({id,select,places,move,close}:Props){
  const {atlas,state}=useBench();
  const catalog=atlas.directory.catalog;
  const stories=catalog?.stories??[];
  const story=stories.find(s=>s.id===id);
  const [query,search]=useState('');
  const [area,scope]=useState('');
  const [filter,narrow]=useState('');
  const previous=useRef('');
  const list=useRef<HTMLDivElement>(null);
  const input=useRef<HTMLInputElement>(null);
  useEffect(()=>{
    if(story||!list.current||!previous.current)return;
    const target=list.current.querySelector<HTMLButtonElement>('[data-story="'+previous.current+'"]');
    const back=target??input.current;
    back?.focus({preventScroll:true});
    back?.scrollIntoView({block:'nearest'});
  },[story]);
  if(story)return <Player key={story.id} story={story} place={places[id]??firstScene}
    go={p=>move(id,p)} back={()=>{previous.current=id;select('');}} close={close}/>;
  const hits=storyResults(atlas.directory,query,area,
    filter==='saved'?(item,scene)=>!!state.study.artifacts[sceneId(item,scene)]:undefined).map(row=>{
    const done=row.story.paths.filter(p=>{
      const end=p.steps.at(-1);
      return end&&state.study.attempts[atlasFor(atlas,'workflow.'+end.topic).entry.id]?.demonstrated;
    }).length;
    return {...row,place:places[row.story.id],done};
  }).filter(({done,place})=>filter==='visited'?!!place:filter==='unfinished'?done<2:filter==='passed'?done===2:true);
  const clear=()=>{search('');scope('');narrow('');input.current?.focus();};
  const launch=(row:typeof hits[number])=>{
    const key=row.story.id;
    move(key,row.stop?.place??row.place??firstScene);
    select(key);
  };
  return <div className="story-shelf" ref={list}>
    <p>Follow the illustrated steps and try both paths. Each ending has a question. This tab remembers your place. Bookmark a step or add a note to find it in your library.</p>
    <section className="story-filters" aria-label="Filter stories">
      <label><Icon name="search" size={16}/>
        <input ref={input} type="search" aria-label="Find a story" placeholder="Search tasks, steps and APIs" maxLength={100}
          value={query} onChange={e=>search(e.currentTarget.value)} onKeyDown={e=>{
            if(e.key==='Enter'&&!e.nativeEvent.isComposing&&hits[0]){e.preventDefault();launch(hits[0]);}
          }}/>
      </label>
      <select aria-label="Story subject" value={area} onChange={e=>scope(e.currentTarget.value)}>
        <option value="">All subjects</option>
        {catalog?.contents.map(a=><option key={a.id} value={a.id}>{a.title}</option>)}
      </select>
      <select aria-label="Story progress" value={filter} onChange={e=>narrow(e.currentTarget.value)}>
        <option value="">Any progress</option>
        <option value="saved">Saved steps</option>
        <option value="visited">Visited this tab</option>
        <option value="unfinished">Checks left</option>
        <option value="passed">Both checks passed</option>
      </select>
      <button type="button" onClick={clear} aria-label="Clear story filters" disabled={!query&&!area&&!filter}>
        <Icon name="reset" size={15}/>Clear</button>
    </section>
    <section className="story-summary" role="status">
      <b>{hits.length} of {stories.length} stories</b>
      {filter==='saved'?<span>{hits.length?'One match per story. Open Bookmarks to see every saved step.':'Bookmark a step or add a note in a story. Clear filters for more results.'}</span>:
        hits.length?(hits.some(row=>row.stop)?<span>Select a match to open that step</span>:null):
        <span>Try another term or clear the filters.</span>}
    </section>
    <div>
      {hits.map(row=>{
        const {story:item,place,stop,matched,done}=row;
        return <button type="button" key={item.id} data-story={item.id} onClick={()=>launch(row)}>
          <StoryArt story={item} position={stop?.place??place??firstScene}/>
          <span><strong>{item.title}</strong><small>{item.question}</small>
            {stop&&<small className="story-hit">{matched?matched+' · ':''}{stop.scene.label}</small>}
            <span>{stop?'Open step '+(stop.place.index+1):place?'Resume step '+(place.index+1):'Explore'}
              <Icon name="next" size={14}/>{done>0&&<small>{done}/2 checks</small>}</span>
          </span>
        </button>;
      })}
    </div>
  </div>;
}
