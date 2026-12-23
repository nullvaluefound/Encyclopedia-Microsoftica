import {ActivityLink} from './ActivityLink';
import { BreakableName } from './BreakableName';
import {OfficeTarget} from './OfficeButton';
import { type PointerEvent, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { labPreset } from '../../application/workbench.ts';
import { atlasFor, type Atlas, type Component } from '../../domain/atlas.ts';
import { advance, chooseEnding, firstScene, sceneId, stage, type Position, type StoryPlaces } from '../../domain/stories.ts';
import { fromPart, parts, stations, taskStop, type Part, type Station, type SystemCursor } from '../../domain/system-view.ts';
import { dialogOpener, type WorkbenchTarget } from './focus';
import { Icon } from './Icon';
import { layerLabels, symbols } from './labels';
import { PresetPrompt } from './PresetPrompt';
import { Artifacts } from './Dossier';
import { StoryTarget } from './RelatedStories';
import { useBench } from './session';
import { points, Workstation } from './Workstation';
import '../styles/system-view.css';

type Props={
  cursor:SystemCursor|undefined;
  move(position:SystemCursor):void;
  close(target:WorkbenchTarget):void;
  places:StoryPlaces;
  lastStory:string;
  remember(id:string,position:Position):void;
};
type View='map'|'api'|'article'|'component'|'editor'|'lesson'|'sources'|'trace';

function Actions({path,node,scene,input,launch,close}:{
  path:Atlas;node:Component;scene:boolean;input:string|undefined;close(target:WorkbenchTarget):void;launch(where:View):void;
}){
  const {state,dispatch}=useBench();
  const [asking,ask]=useState(false);
  const target=input?labPreset(path,state,input):undefined;
  function openLab(replace=false){
    if(!target){launch('editor');return;}
    if(target.conflict&&!replace){ask(true);return;}
    close('editor');
    dispatch({type:'lab-preset',id:path.workflow.id,label:target.label,language:target.language,replace});
  }
  const done=path.records.learningSteps.filter(step=>state.study.attempts[step.id]?.demonstrated).length;
  return <div className="pc-actions">
    <div>
      <button className="primary" type="button" onClick={()=>launch('map')}><Icon name="diagram" size={16}/>Open map</button>
      <button type="button" onClick={()=>launch('trace')}><Icon name="trace" size={16}/>{scene?'Trace step':'Trace'}</button>
      <button type="button" onClick={()=>launch('article')}><Icon name="book" size={16}/>Article</button>
    </div>
    <div>
      <button type="button" onClick={()=>launch('component')} title={'Read about '+node.title}>
        <Icon name={symbols[node.componentType]} size={16}/>Entry
      </button>
      <button type="button" onClick={()=>launch('sources')}><Icon name="source" size={16}/>Sources</button>
      <button type="button" onClick={()=>launch('lesson')} title={done+' of '+path.records.learningSteps.length+' checks passed'}>
        <Icon name="route" size={16}/>Lesson
      </button>
    </div>
    <div className="pc-code">
      <button type="button" aria-haspopup={target?.conflict?'dialog':undefined} onClick={dialogOpener(()=>openLab())}>
        <Icon name="lab" size={18}/><span>Try lab{target?' · '+target.label:''}<code>{path.call}</code></span><Icon name="next" size={15}/>
      </button>
      <button type="button" onClick={()=>launch('api')}><Icon name="code" size={16}/>{path.chapter?.lab.helper?'Helper':'API'}</button>
    </div>
    {asking&&target&&<PresetPrompt path={path} target={target} cancel={()=>ask(false)}
      keep={()=>launch('editor')} replace={()=>openLab(true)}/>}
  </div>;
}

function Selectors({spot,path,node,choose}:{spot:Station;path:Atlas;node:Component;choose(topic:string,component?:string):void}){
  const {atlas}=useBench();
  const {area,section,topic}=spot;
  const options=area.sections.flatMap(group=>group.topics);
  const article=atlas.directory.catalog?.articles[topic];
  const jump=(direction:number)=>choose(options[(options.indexOf(topic)+direction+options.length)%options.length]??topic);
  return <>
    <div className="pc-headline">
      <small>{spot.part.name} · {options.length} maps</small>
      <h3>{area.title}</h3>
    </div>
    <label>Section
      <select title={section.title} value={section.title} onChange={e=>{
        const id=area.sections.find(s=>s.title===e.target.value)?.topics[0];
        if(id)choose(id);
      }}>{area.sections.map(group=><option key={group.title} value={group.title}>{group.title}</option>)}</select>
    </label>
    <div className="pc-topic">
      <button type="button" aria-label="Previous system topic" title="Previous topic" onClick={()=>jump(-1)}><Icon name="back"/></button>
      <label>Topic · {options.indexOf(topic)+1} / {options.length} <span className="pc-topic-wide">{path.label}</span>
        <select title={path.label} value={topic} onChange={e=>choose(e.target.value)}>
          {area.sections.map(group=><optgroup key={group.title} label={group.title}>
            {group.topics.map(id=><option key={id} value={id}>{atlas.directory.slices.get('workflow.'+id)?.label}</option>)}
          </optgroup>)}
        </select>
      </label>
      <button type="button" aria-label="Next system topic" title="Next topic" onClick={()=>jump(1)}><Icon name="next"/></button>
    </div>
    <label>Component · {path.nodes.length}
      <select title={node.title} value={node.id} onChange={e=>choose(topic,e.target.value)}>
        {path.nodes.map(component=><option key={component.id} value={component.id}
          title={component.title} aria-label={component.title}>
          {component.title.length>28?component.shortTitle:component.title}
        </option>)}
      </select>
    </label>
    <div className="pc-reading" data-layer={node.layer}>
      <small><Icon name={symbols[node.componentType]} size={15}/>{layerLabels[node.layer][0]} · {node.epistemicLabel}</small>
      <b><BreakableName name={node.title}/></b>
      <p>{node.responsibility}</p>
    </div>
    {article&&<details key={topic} className="pc-question">
      <summary>{article.question}</summary>
      <p>{article.answer}</p>
    </details>}
  </>;
}

type SceneProps={
  active:Station;index:number;stops:Part['area'][]|undefined;pick(part:Part):void;zoomed:boolean;
};

function Illustration({active,index,stops,pick,zoomed}:SceneProps){
  const {atlas}=useBench();
  const holder=useRef<HTMLDivElement>(null);
  const board=useRef<HTMLFieldSetElement>(null);
  const [preview,show]=useState<Part>();
  const {part}=active;
  const {areas}=stations(atlas.directory);
  const caption=preview??part;
  const drag=useRef<{id:number;left:number;top:number;x:number;y:number;hit:Part|undefined;moved:boolean}|undefined>(undefined);
  function hotspot(el:EventTarget|null){
    const key=el instanceof Element?el.closest('[data-hit]')?.getAttribute('data-hit'):undefined;
    return key?parts.find(item=>item.area===key):undefined;
  }
  function start(e:PointerEvent<HTMLDivElement>){
    if(!e.isPrimary||e.button!==0||!(e.target instanceof SVGElement))return;
    const holder=e.currentTarget;
    drag.current={id:e.pointerId,left:holder.scrollLeft,top:holder.scrollTop,x:e.clientX,y:e.clientY,hit:hotspot(e.target),moved:false};
    if(e.pointerType==='mouse')holder.setPointerCapture(e.pointerId);
  }
  function point(e:PointerEvent<HTMLDivElement>){
    const from=drag.current;
    if(!from||from.id!==e.pointerId){
      if(e.pointerType==='mouse'&&e.target instanceof SVGElement)show(hotspot(e.target));
      return;
    }
    const dx=e.clientX-from.x;
    const dy=e.clientY-from.y;
    if(Math.abs(dx)+Math.abs(dy)>5)from.moved=true;
    if(from.moved&&zoomed&&e.pointerType==='mouse'){
      e.currentTarget.scrollTo(from.left-dx,from.top-dy);
      e.currentTarget.dataset.dragging='true';
      show(undefined);
    }
  }
  function clear(e:PointerEvent<HTMLDivElement>){
    if(drag.current?.id!==e.pointerId)return;
    drag.current=undefined;
    delete e.currentTarget.dataset.dragging;
  }
  function end(e:PointerEvent<HTMLDivElement>){
    const from=drag.current;
    clear(e);
    if(!from||from.id!==e.pointerId||from.moved||!from.hit)return;
    const here=hotspot(document.elementFromPoint(e.clientX,e.clientY));
    if(here&&here===from.hit){show(undefined);pick(here);}
  }
  useLayoutEffect(()=>{
    const picture=holder.current;
    const scene=board.current;
    if(!picture||!scene)return;
    function center(){
      if(!picture||!scene)return;
      const {x,y,targetX,targetY}=points[part.area];
      picture.scrollLeft=zoomed?scene.clientWidth*(x+targetX)/1440-picture.clientWidth/2:0;
      picture.scrollTop=zoomed?scene.clientHeight*(y+targetY)/980-picture.clientHeight/2:0;
    }
    center();
    const observer=new ResizeObserver(center);
    observer.observe(picture);
    return ()=>observer.disconnect();
  },[zoomed,part]);
  return <>
    <div className="pc-window" ref={holder} data-peek={preview?.area}
      onPointerDown={start} onPointerMove={point} onPointerUp={end} onPointerCancel={clear} onLostPointerCapture={clear}
      onPointerLeave={()=>show(undefined)} data-zoomed={zoomed} data-zone={part.area}>
      <fieldset ref={board} className="pc-board" onKeyDown={e=>{
        if(e.altKey||e.ctrlKey||e.metaKey||!(e.target instanceof HTMLButtonElement))return;
        const zone=e.target.dataset.callout;
        const active=parts.findIndex(item=>item.area===zone);
        const key=e.key;
        if(active<0||!['ArrowLeft','ArrowUp','ArrowRight','ArrowDown','Home','End'].includes(key))return;
        e.preventDefault();
        const offset=key==='ArrowLeft'||key==='ArrowUp'?-1:1;
        const next=key==='Home'?parts[0]:key==='End'?parts.at(-1):parts[(active+parts.length+offset)%parts.length];
        if(next)e.currentTarget.querySelector<HTMLButtonElement>('[data-callout="'+next.area+'"]')?.focus();
      }}>
        <legend className="sr">Choose a part of the computer</legend>
        <Workstation area={part.area} index={index} stops={stops}/>
        {parts.map(item=>{
          const {x,y,symbol}=points[item.area];
          const name=item.name+' · '+areas.get(item.area)?.title;
          return <button key={item.area} type="button" data-zone={item.area} data-callout={item.area}
            aria-pressed={item===part} aria-label={name} title={name}
            style={{left:(100*x/720)+'%',top:(100*y/490)+'%'}}
            onPointerEnter={e=>{if(e.pointerType==='mouse'&&!drag.current)show(item);}} onPointerLeave={()=>show(undefined)}
            onFocus={e=>{if(e.currentTarget.matches(':focus-visible'))show(item);}} onBlur={()=>show(undefined)}
            onClick={()=>{show(undefined);pick(item);}}>
            <Icon name={symbol} size={18}/><span>{item.name}</span>
          </button>;
        })}
      </fieldset>
    </div>
    <div className="pc-caption" data-zone={caption.area}>
      <Icon name={points[caption.area].symbol}/><b>{caption.name}</b><Icon name="next" size={15}/>
      <span>{areas.get(caption.area)?.title}</span>
    </div>
  </>;
}

export default function SystemView({cursor,move,close,places,lastStory,remember}:Props){
  const {atlas,state,current,env,dispatch}=useBench();
  const {catalog,topics}=stations(atlas.directory);
  const here=atlas.workflow.id.slice(9);
  const selected=atlas.componentOf(atlas.get(current.selectedId))??atlas.startNode;
  const office=useContext(OfficeTarget);
  const openStory=useContext(StoryTarget);
  const preferred=catalog.stories.find(row=>row.id===lastStory)??catalog.stories[0];
  if(!preferred)throw Error('No Windows tasks.');
  const position=cursor??{mode:'parts',story:preferred.id,place:places[preferred.id]??firstScene,topic:here,component:selected};
  const tasks=position.mode==='tasks';
  const story=catalog.stories.find(row=>row.id===position.story)??preferred;
  const place=places[story.id]??position.place;
  const {index,choice}=place;
  const {current:scene,steps,selecting,final,fork}=stage(story,place);
  const {event,place:sceneSpot}=taskStop(atlas.directory,scene);
  const stops=steps.map(s=>taskStop(atlas.directory,s).place.part.area);
  const spot=tasks?sceneSpot:topics.get(position.topic);
  if(!spot)throw Error('No matching system part.');
  const path=atlasFor(atlas,'workflow.'+spot.topic);
  const node=path.node(tasks?event.componentId:position.component||path.startNode);
  const [playing,play]=useState(false);
  const [zoomed,zoom]=useState(false);
  const [speed,pace]=useState(1);
  const main=useRef<HTMLDivElement>(null);
  const seek=useRef<HTMLFieldSetElement>(null);
  const returnToControls=useRef(false);
  const detail=useRef<HTMLElement>(null);
  const positionKey=tasks?story.id+'.'+choice+'.'+index:spot.topic+'.'+node.id;
  const viewed=useRef(positionKey);
  useLayoutEffect(()=>{
    if(viewed.current===positionKey)return;
    viewed.current=positionKey;
    const section=detail.current;
    if(section&&!section.contains(document.activeElement))section.scrollTop=0;
  },[positionKey]);
  const manual=!!(state.reduced||state.discrete||state.study.preferences?.reduceMotion);
  const running=playing&&tasks&&!manual&&!selecting&&!final;
  const alter=useRef(remember);
  useEffect(()=>{alter.current=remember;},[remember]);
  useEffect(()=>{
    function hide(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useEffect(()=>{
    if(!running||document.hidden){if(playing)play(false);return;}
    return env.later(()=>alter.current(story.id,advance(story,place)),9000/speed);
  },[story,place,playing,running,speed,env]);
  useLayoutEffect(()=>{
    if(!returnToControls.current)return;
    returnToControls.current=false;
    seek.current?.focus({preventScroll:true});
    seek.current?.scrollIntoView({block:'nearest'});
  });

  function change(next:Partial<SystemCursor>){
    play(false);
    move({...position,...next});
  }
  function choose(topic:string,component=''){
    change({mode:'parts',topic,component});
  }
  function inspect(part:Part){
    change({...fromPart(part),mode:'parts'});
  }
  function step(next:Position,focus=false){
    play(false);
    if(next.index<0||next.index>=story.start.length+(next.choice===null?0:story.paths[next.choice].steps.length))return;
    returnToControls.current=focus;
    remember(story.id,next);
  }
  function toggle(){
    if(manual||selecting)return;
    if(final)remember(story.id,firstScene);
    play(!running);
  }
  function launch(where:View){
    play(false);
    close(where==='sources'?'context':where);
    if(where==='lesson'){
      dispatch({type:'lesson',id:path.entry.id});
      return;
    }
    const lab=where==='api'||where==='editor';
    const target=lab?path.labAnchor:tasks&&where!=='component'?event.id:node.id;
    dispatch({type:'topic',id:path.workflow.id,selectedId:target,
      route:where==='article'||where==='component'||where==='api'?where:'explore',
      pane:where==='trace'?'trace':where==='editor'?'simulation':where==='sources'?'context':'architecture',
      tab:where==='sources'?'Sources':'Overview'});
  }
  function nextTask(id:string){
    change({story:id,place:places[id]??firstScene,mode:'tasks'});
  }
  const title=selecting?'Choose a path':choice===null?'Step '+(index+1):'Step '+(index+1)+' / '+steps.length;
  const label=manual?'Choose a step manually':selecting?'Choose an ending':final?'Replay task':running?'Pause task':'Play task';
  const stop=()=>play(false);
  const showDetail=()=>{
    const target=main.current?.querySelector<HTMLElement>('.pc-details');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'start'});
  };
  const goBack=()=>{
    const target=main.current?.querySelector<HTMLElement>('.pc-switch button[aria-pressed=true]');
    target?.focus({preventScroll:true});
    main.current?.closest('dialog')?.scrollTo(0,0);
  };
  return <div className="system-view" ref={main} data-manual={manual} data-mode={position.mode}>
      <ActivityLink to={tasks?{type:'task',scene:sceneId(story,scene)}:
        {type:'system',topic:spot.topic,component:node.id}} pause={stop}/>
    <div className="pc-top">
      <fieldset className="pc-switch">
        <legend className="sr">Choose a system view</legend>
        <button type="button" aria-pressed={!tasks} onClick={()=>change({mode:'parts'})}>
          <Icon name="pc" size={16}/>Explore parts
        </button>
        <button type="button" aria-pressed={tasks} onClick={()=>nextTask(story.id)}>
          <Icon name="trace" size={16}/>Follow a task
        </button>
        {office&&!!catalog.infrastructure.length&&<button className="pc-office" type="button" aria-label="Infrastructure" title="Explore Windows infrastructure"
          onClick={()=>office()}>
          <Icon name="network" size={16}/><span>Infrastructure</span><b>Office</b>
        </button>}
      </fieldset>
      {tasks?<select title={story.title} value={story.id} aria-label="Windows task" onChange={e=>nextTask(e.target.value)} onFocus={stop}>
        {catalog.stories.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
      </select>:<select title={spot.area.title} value={spot.area.id} aria-label="Windows subject area"
        onChange={e=>{const next=parts.find(p=>p.area===e.target.value);if(next)inspect(next);}}>
        {parts.map(item=><option key={item.area} value={item.area}>{item.name} · {stations(atlas.directory).areas.get(item.area)?.title}</option>)}
      </select>}
      <button type="button" className="pc-current" aria-label="Current map" title={'Locate '+atlas.label} onClick={()=>choose(here,selected)}>
        <Icon name="compass" size={17}/>Current map
      </button>
    </div>
    <div className="pc-layout">
      <div className="pc-stage">
        <div className="pc-toolbar">
          <strong>{tasks?title:parts.length+' areas · '+topics.size+' maps'}</strong>
          <button type="button" className="pc-jump" onClick={showDetail}>{tasks&&selecting?'Choose':'Details'}<Icon name="down" size={15}/></button>
          <button type="button" aria-pressed={zoomed} onClick={()=>zoom(!zoomed)}><Icon name="expand" size={15}/>{zoomed?'Fit':'Zoom'}</button>
        </div>
        <Illustration active={spot} pick={inspect} stops={tasks?stops:undefined} index={tasks?index:0} zoomed={zoomed}/>
        {tasks&&<div className="pc-mini"><Icon name="trace"/>{scene.label}</div>}
        {tasks&&<div className="pc-playback">
          <fieldset ref={seek} tabIndex={-1} aria-label="Task playback" onKeyDown={e=>{
            if(e.target instanceof HTMLSelectElement||e.altKey||e.metaKey||e.ctrlKey)return;
            if(e.key==='ArrowLeft'){e.preventDefault();step({index:index-1,choice});}
            if(e.key==='ArrowRight'&&!selecting&&!final){e.preventDefault();step(advance(story,place));}
          }}>
            <button type="button" className="pc-play" title={label} aria-label={label}
              aria-disabled={selecting||manual} onClick={toggle}><Icon name={running?'pause':final?'reset':'play'}/></button>
            <button type="button" aria-disabled={!index} aria-label="Previous task step" title="Previous task step"
              onClick={()=>step({index:index-1,choice})}><Icon name="back"/></button>
            <button type="button" aria-disabled={selecting||final} aria-label="Next task step" title="Next task step"
              onClick={()=>{if(!selecting&&!final)step(advance(story,place));}}><Icon name="next"/></button>
            <select value={speed} aria-label="Task speed" disabled={manual} onChange={e=>pace(Number(e.target.value))}>
              <option value="0.5">0.5×</option><option value="1">1×</option><option value="2">2×</option>
            </select>
            <button type="button" title="Restart task" aria-label="Restart task" onClick={()=>step(firstScene)}><Icon name="reset"/></button>
          </fieldset>
          <nav aria-label="Task steps">
            {steps.map((item,i)=><button key={item.topic+'.'+item.event} type="button" aria-current={i===index?'step':undefined}
              title={item.label} aria-label={'Step '+(i+1)+' · '+item.label} onClick={()=>step({index:i,choice})}>
              {i===fork?<Icon name="route" size={15}/>:i+1}
            </button>)}
          </nav>
        </div>}
        <small className="pc-guide">{zoomed?'Drag or scroll to move. Tab through the parts or choose Fit to see everything. ':tasks?(manual?'Select a step to advance manually. ':'Follow the highlighted areas. ')+
          'Explore parts to inspect an area. Your story step stays in this tab.':'Choose a part to explore the related topics. The drawing groups subjects by function. It represents no particular machine.'}</small>
      </div>
      <section ref={detail} className="pc-details" aria-label="Selected area" tabIndex={-1} data-zone={spot.part.area} onFocusCapture={stop} onPointerDownCapture={stop}>
        <span className="sr" role="status">{tasks?'Step '+(index+1)+' · '+scene.label+' · ':''}{spot.area.title} · {path.label} · {node.title}</span>
        {tasks?<div className="pc-task">
          <div className="pc-headline">
            <small>{index>fork&&choice!==null?story.paths[choice].name:story.title}</small>
            <h3>{scene.label}</h3>
          </div>
          <p>{scene.body}</p>
          <div className="pc-reading" data-layer={node.layer}>
            <small><Icon name={symbols[node.componentType]} size={15}/>{layerLabels[node.layer][0]} · {path.label}</small>
            <b><BreakableName name={node.title}/></b>
            <p>{event.summary}</p>
          </div>
          {selecting&&<fieldset className="pc-choice">
            <legend>{story.decision}</legend>
            {([0,1] as const).map(i=><button type="button" key={i} aria-pressed={choice===i} onClick={()=>step(chooseEnding(story,i),true)}>
              <b>{i?'B':'A'}</b>{story.paths[i].name}<Icon name="next" size={16}/>
            </button>)}
          </fieldset>}
          <div className="pc-related">
            {final&&<button type="button" onClick={()=>step({choice,index:fork},true)}>Other ending</button>}
            {openStory&&<button type="button" onClick={()=>openStory(story.id,place)}>
              <Icon name="stories" size={16}/>Full story
            </button>}
            <button type="button" onClick={()=>choose(scene.topic,node.id)}>Explore topic</button>
          </div>
        </div>:<Selectors spot={spot} path={path} node={node} choose={choose}/>}
        <Actions path={path} node={node} scene={tasks} input={tasks?scene.preset:undefined} launch={launch} close={close}/>
        {tasks&&<Artifacts key={sceneId(story,scene)} id={sceneId(story,scene)} pause={stop}/>}
        <button type="button" className="pc-jump pc-back" onClick={goBack}><Icon name="up" size={15}/>Back to system</button>
      </section>
    </div>
  </div>;
}
