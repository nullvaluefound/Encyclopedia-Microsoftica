import {InvestigationAccess,InvestigationButton} from './InvestigationButton';
import {OfficeTarget} from './OfficeButton';
import type {OfficePosition} from '../../domain/office.ts';
import { Experiments,type Experiment } from './ExperimentButton';
import type { SystemCursor } from '../../domain/system-view.ts';
import { ListingBrowser, type ListingTarget } from './ListingButton';
import { lazy, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent } from 'react';
import { hashFor } from '../../application/navigation.ts';
import { startTour, tourView, type Tour } from '../../application/tour.ts';
import { homeAtlas, atTrace, title } from '../../domain/atlas.ts';
import { curriculum, progress, overall, progressLabel, defaults, initialStudy } from '../../domain/learning.ts';
import { hotTopics, topicGlyph } from './Courses';
import { Architecture } from './Architecture';
import { BranchAccess } from './BranchButton';
import { inspectTree,recordChange,type Exploration } from '../../domain/exploration.ts';
import { connections } from '../../domain/connections.ts';
import { Article } from './Article';
import type { Places } from './ReadingPlace';
import { dialogOpener, focusAfterOpen, focusDestination, focusNextFrame, type WorkbenchTarget } from './focus';
import type { StoryPlaces } from '../../domain/stories.ts';
import { StoryTarget } from './RelatedStories';
import { useReflow } from './use-reflow';
import { BuildRoute, Connections, type RouteChoice } from './Connections';
import type { RouteDraft } from '../../domain/route-draft.ts';
import { Dialog,Enhancement } from './Controls';
import { Dossier } from './Dossier';
import { Divider } from './Divider';
import { Icon, type Glyph } from './Icon';
import { Learning } from './Learning';
import { Library, type LibraryPage } from './Library';
import { Programs, type ProgramTarget } from './ProgramButton';
import { SourceBrowser } from './SourceButton';
import type { ResultTarget } from '../../domain/results.ts';
import { ResultBrowser } from './ResultButton';
import type { FileTarget } from '../../domain/system-files.ts';
import { FileBrowser } from './FileButton';
import { PracticeTarget } from './CodeGuide';
import { Search } from './Search';
import { Simulator } from './Simulator';
import { Workpad } from './Trace';
import {PaneJump,focusJump,type Jump} from './PaneJump';
import { MapPlayer } from './MapPlayer';
import { StepTarget, type StepDestination } from './StepButton';
import { ApiReference } from './ApiReference';
import { ComponentEntry } from './ComponentEntry';
import { Walkthrough } from './Walkthrough';
import { GuidedTour } from './Tour';
import { counted, tabsLabel } from './labels';
import { SessionProvider, useBench, useSession, type ShellProps } from './session';
import { MapProvider } from './map-context';

const RouteBuilder=lazy(()=>import('./RouteBuilder'));
const BranchMap=lazy(()=>import('./BranchMap'));
const Infrastructure=lazy(()=>import('./Infrastructure'));
const SystemView=lazy(()=>import('./SystemView'));
const Investigations=lazy(()=>import('./Investigations'));
const Stories=lazy(()=>import('./Stories'));

function Header({ open, connect, begin, walk }: { open(page: LibraryPage): void; connect():void; begin():void; walk():void }) {
  const {atlas,current,state,dispatch,initial,needsBackup}=useBench();
  const theme=state.study.preferences?.theme??'dark';
  const review=Object.entries(state.study.attempts).filter(([id,a])=>a.latest!==atlas.lesson(id).check.answer).length;
  const home=homeAtlas(atlas);
  return <header className="global-header" data-region="header">
    <a className="brand" href={hashFor(home,initialStudy(home).context)}
      aria-label="Encyclopedia Microsoftica home" onClick={e=>{
        e.preventDefault(); dispatch({type:'topic',id:home.workflow.id});
      }}>
      <img src={`${import.meta.env.BASE_URL}atlas.svg`} alt="" width="30" height="30" />
      {import.meta.env.MODE==='pages'?<span><small>Encyclopedia</small><b>Micro</b>softica</span>:<span><b>Micro</b>softica</span>}
    </a>
    <Search openPage={open} connect={connect} begin={begin} walk={walk}/>
    <div className="actions">
      {!!atlas.directory.catalog?.contents.length&&<button type="button" className="open-system" aria-label="Windows system view"
        title="Explore the system visually" aria-haspopup="dialog" onClick={dialogOpener(()=>open('system'))}>
        <Icon name="pc"/><span>System</span>
      </button>}
      {!!atlas.directory.catalog?.stories.length&&<button type="button" className="open-stories" aria-label="Windows stories" title="Windows stories" aria-haspopup="dialog" onClick={dialogOpener(()=>open('stories'))}>
        <Icon name="stories"/><span>Stories</span>
      </button>}
      <button type="button" className="open-index" aria-label="Encyclopedia index" title="Encyclopedia index" aria-haspopup="dialog" onClick={dialogOpener(()=>open('index'))}>
        <Icon name="list"/><span>Index</span>
      </button>
      <button type="button" onClick={()=>dispatch({type:'preferences',changes:{theme:theme==='dark'?'light':'dark'}})}
        aria-label="Toggle theme" title={'Theme · '+theme} className="theme-switch">
        <Icon name={theme==='dark'?'sun':'moon'}/><span>Theme</span>
      </button>
      <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>open('help'))} aria-label="Help" title="Help (?)"><Icon name="help"/></button>
      <button type="button" className="review" aria-haspopup="dialog" onClick={dialogOpener(()=>open('updates'))} aria-label="Study reminders"
        title={counted(review,'question')+' to review'}><Icon name="bell"/>{review>0 && <b>{review}</b>}</button>
      <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>open('saved'))} aria-label="Bookmarks" title="Bookmarks and notes"><Icon name="bookmark"/></button>
      <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>open('storage'))} aria-label="Learning state"
        className={initial.mode==='portable'||needsBackup?'portable-storage':''} data-changed={needsBackup}
        title={needsBackup?'Export your learning state before closing':initial.mode==='portable'?import.meta.env.MODE==='pages'?'Web edition · save or load your learning state':'Portable edition · save or load your learning state':'Learning state'}>
        <Icon name="storage"/>
        {(initial.mode==='portable'||needsBackup)&&<span>{needsBackup?'Export changes':'Save / load'}</span>}
      </button>
      <button type="button" className="profile" aria-label="Display settings" title="Display settings" aria-haspopup="dialog" onClick={dialogOpener(()=>open('settings'))}>
        <span data-route={current.route}><Icon name="user" size={16}/></span><Icon name="caret" size={14}/>
      </button>
    </div>
  </header>;
}

function TopicList({show,close,visit}:{show():void;close():void;visit(event:MouseEvent):void}) {
  const {atlas,current,dispatch}=useBench();
  const home=homeAtlas(atlas);
  const topicId=atlas.workflow.id;
  const topics=['windows',...Object.keys(hotTopics),'file-open'].map(item=>'workflow.'+item);
  if(!topics.includes(atlas.workflow.id))topics.splice(1,0,atlas.workflow.id);
  const list=useRef<HTMLDivElement>(null);
  const [availability,change]=useState(0);
  useLayoutEffect(()=>{
    const rail=list.current;
    if(!rail)return;
    function scroll(){
      if(!rail)return;
      const previous=rail.scrollTop>1;
      const later=rail.scrollTop+rail.clientHeight+1<rail.scrollHeight;
      change((previous?1:0)+(later?2:0));
    }
    function reveal(){
      if(!rail?.clientHeight)return;
      const first=rail.querySelector('a');
      if(!first)return;
      const area=rail.getBoundingClientRect();
      // Fit an integer number of shortcuts on a page. A long translated
      // label can still grow beyond the minimum and scroll into view.
      const minimum=parseFloat(getComputedStyle(first).minHeight);
      const room=area.height-4; // Two pixels of scroll padding at each end
      if(minimum>0){
        const count=Math.max(1,Math.min(rail.children.length,Math.floor((room+0.01)/minimum)));
        const size=Math.max(minimum,Math.min(minimum*1.35,room/count))+'px';
        if(rail.style.getPropertyValue('--shortcut-height')!==size)rail.style.setProperty('--shortcut-height',size);
      }
      const target=rail.querySelector<HTMLElement>('[data-topic="'+topicId+'"]')??first;
      const rect=target.getBoundingClientRect();
      if(rect.bottom>area.bottom-1)rail.scrollTop+=rect.bottom-area.bottom+2;
      else if(rect.top<area.top+1)rail.scrollTop+=rect.top-area.top-2;
    }
    reveal();scroll();
    const observer=new ResizeObserver(()=>{reveal();scroll();});
    observer.observe(rail);
    for(const row of rail.children)observer.observe(row);
    const navigate=(e:KeyboardEvent)=>{
      const items=[...rail.querySelectorAll<HTMLElement>('a,button')];
      const index=items.indexOf(e.target as HTMLElement);
      const next=e.key==='Home'?0:e.key==='End'?items.length-1:e.key==='ArrowDown'?index+1:e.key==='ArrowUp'?index-1:-1;
      if(index<0||!items[next])return;
      e.preventDefault();items[next].focus();
    };
    rail.addEventListener('keydown',navigate);
    rail.addEventListener('scroll',scroll);
    return ()=>{observer.disconnect();rail.removeEventListener('scroll',scroll);rail.removeEventListener('keydown',navigate);};
  },[topicId]);
  function advance(direction:number) {
    const rail=list.current;
    if(!rail)return;
    const target=rail.getBoundingClientRect();
    const bounds=[...rail.children].map(item=>item.getBoundingClientRect());
    const next=direction===1?bounds.find(rect=>rect.bottom>target.bottom+1):
      bounds.reverse().find(rect=>rect.top<target.top-1);
    if(!next)return;
    rail.scrollTop+=direction===1?next.top-target.top-2:next.bottom-target.bottom+2;
  }
  return <>
    <div className="rail-title" data-pages={!!availability}>
      <span className="eyebrow">Explore</span>
      <button type="button" className="all-topics" aria-haspopup="dialog" onClick={dialogOpener(show)} aria-label={'All topics '+atlas.directory.slices.size}>
        <span className="more-label">All topics</span><span className="less-label">Topics</span>
        <span className="topic-count">{atlas.directory.slices.size}</span>
      </button>
      {availability!==0&&<div className="topic-pages">
        <button type="button" title="Earlier shortcuts" aria-label="Earlier topic shortcuts"
          aria-disabled={!(availability&1)} onClick={()=>advance(-1)}><Icon name="up" size={15}/></button>
        <button type="button" title="More shortcuts" aria-label="More topic shortcuts"
          aria-disabled={!(availability&2)} onClick={()=>advance(1)}><Icon name="down" size={15}/></button>
      </div>}
    </div>
    <div className="rail-topics" ref={list}>
      <a href={hashFor(atlas,{...current,route:'explore'})} aria-current={current.route==='explore'&&atlas.workflow.id===home.workflow.id?'page':undefined}
        data-current={atlas.workflow.id===home.workflow.id}
        aria-label="Explore" onClick={event=>{
          if(current.route!=='explore')visit(event);
          else {event.preventDefault();close();dispatch({type:'topic',id:home.workflow.id});}
        }}><Icon name="diagram"/>Architecture Explorer</a>
      {topics.slice(1).map(key=>{
        const slice=atlas.directory.slices.get(key);
        if(!slice)return null;
        const active=atlas.workflow.id===key;
        return <button type="button" key={key} data-topic={key} data-current={active} onClick={()=>{
          close();dispatch({type:'topic',id:key});
        }} aria-current={active&&current.route!=='learn'?'page':undefined}>
          <Icon name={topicGlyph(key.slice(9))} size={17}/>{slice.label}
        </button>;
      })}
    </div>
  </>;
}

function PathShortcuts({active}:{active:ReturnType<typeof curriculum>['active']}){
  const {atlas,dispatch}=useBench();
  const follow=useRef(false);
  useLayoutEffect(()=>{
    if(!follow.current)return;
    follow.current=false;
    document.getElementById('learning-preview')?.focus();
  });
  if(!active)return null;
  return <section className="rail-path" aria-label="Current learning path">
    <div className="eyebrow">Current path</div>
    <h3>{active.title}</h3>
    <ol>{active.members.map((topic,i)=>{
      const lesson=topic.next??atlas.directory.slices.get(topic.id)?.records.learningSteps[0];
      if(!lesson)return null;
      const passed=topic.done===topic.total;
      return <li key={topic.id}>
        <button type="button" aria-current={active.position===i?'step':undefined} onClick={()=>{
          follow.current=true;
          dispatch({type:'lesson',id:lesson.id});
        }}>
          <span className="path-sequence" data-complete={passed}>{passed?<Icon name="check" size={13}/>:i+1}</span>
          <span>{topic.label}</span>
          <small><span className="sr">Checks passed </span>{topic.done}/{topic.total}</small>
        </button>
      </li>;
    })}</ol>
  </section>;
}

function Rail({open}:{open(page:LibraryPage):void}) {
  const {atlas,state,current,dispatch,initial}=useBench();
  const {next}=progress(atlas,state.study);
  const plan=useMemo(()=>curriculum(atlas,state.study).active,[atlas,state.study]);
  const {done,total}=plan??progress(atlas,state.study);
  const upcoming=next??plan?.next?.next;
  const nextTopic=!next&&upcoming?plan?.next:undefined;
  const finished=done===total;
  const ratio=100*done/total;
  const pathName=plan?.title??atlas.workflow.title;
  const [menu,setMenu]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const learn=current.route==='learn';
  const requestedPage=useRef('');
  useLayoutEffect(()=>{
    const id=requestedPage.current;
    if(!id)return;
    requestedPage.current='';
    document.getElementById(id)?.focus();
  });
  const reading=current.route==='article';
  const resume=(!!initial.data&&!state.generation)||!!Object.keys(state.study.attempts).length||current.trail.some(t=>atlas.indexed.has(t.traceId));
  const action=atlas.chapter ? resume?'Resume lesson':'Start learning' : resume?'Resume file-open path':'Start the file-open path';
  function close() {
    if (menu) {setMenu(false);trigger.current?.focus();}
  }
  function show(page:LibraryPage) {close();open(page);}
  function visit(route:'explore'|'learn',event?:MouseEvent,resumePath=false){
    event?.preventDefault();
    close();
    requestedPage.current=route==='learn'?'learning-preview':'architecture-workspace';
    dispatch(resumePath&&upcoming ? {type:'lesson',id:upcoming.id}:{type:'navigate',route});
  }
  return <nav className="rail" data-region="nav" aria-label="Primary navigation"
      onKeyDown={event=>{if(event.key==='Escape')close();}}>
    <button className="menu" ref={trigger} type="button" aria-expanded={menu} onClick={()=>setMenu(!menu)}>
      <Icon name="menu"/>Menu<span>· {learn?'Learn':reading?'Article':current.route==='component'?'Entry':current.route==='api'?'Reference':'Explore'}</span>
    </button>
    {!!atlas.directory.catalog?.stories.length&&<button type="button" aria-haspopup="dialog" className="rail-stories"
      onClick={dialogOpener(()=>show('stories'))} aria-label="Windows stories"><Icon name="stories"/>Stories</button>}
    {!!atlas.directory.catalog?.contents.length&&<button type="button" aria-haspopup="dialog" className="rail-system"
      onClick={dialogOpener(()=>show('system'))} aria-label="Windows system view"><Icon name="pc"/><span>System</span></button>}
    <div className="rail-content" data-open={menu}>
      <div className="rail-commands">
        <TopicList show={()=>show('topics')} close={close} visit={event=>visit('explore',event)}/>
        <PathShortcuts active={plan}/>
        <div className="rail-study">
        <p className="eyebrow">Learn</p>
        <button type="button" className="mobile-reminders" aria-haspopup="dialog" onClick={dialogOpener(()=>show('updates'))}><Icon name="bell"/>Study reminders</button>
        <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>show('labs'))} aria-label="Guided labs"><Icon name="lab"/><span className="long-label">Guided labs</span><span className="short-label">Labs</span></button>
        <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>show('glossary'))}><Icon name="book"/>Glossary</button>
        <button type="button" aria-haspopup="dialog" onClick={dialogOpener(()=>show('paths'))} aria-label="Learning paths"><Icon name="route"/><span className="long-label">Learning paths</span><span className="short-label">Paths</span></button>
        </div>
      </div>
      <div className="progress box">
        <a className="ring-block" href={hashFor(atlas,{...current,route:'learn'})} aria-label="Learn"
          title={'Open lesson · '+pathName} aria-describedby="rail-checks"
          aria-current={learn?'page':undefined} onClick={event=>visit('learn',event)}>
          <span className="ring" aria-hidden="true">
            <svg aria-hidden="true" viewBox="0 0 48 48" fill="none" strokeWidth="4">
              <circle cx="24" cy="24" r="20" stroke="var(--subtle)"/>
              <circle cx="24" cy="24" r="20" stroke="var(--complete)" pathLength="100" strokeLinecap="round"
                strokeDasharray={ratio+' 100'} visibility={done?'visible':'hidden'} transform="rotate(-90 24 24)"/>
            </svg><strong>{progressLabel({done,percent:Math.floor(ratio)})}</strong>
          </span>
          <span id="rail-checks"><b>Current path</b><span className="sr">{pathName}</span><small>{done} of {total} checks passed</small></span>
        </a>
        <progress value={done} max={total} aria-label={'Checks in '+pathName}/>
        <p className="next-goal">{upcoming?.title??(finished?'Path complete':'Topic complete')}</p>
        <div className="rail-next">
          {finished?
            <button type="button" className="text-link" aria-haspopup="dialog" onClick={dialogOpener(()=>show('progress'))}>
              <span>Review path</span><Icon name="chart" size={17}/>
            </button>
          :<>
            <button type="button" className="text-link" onClick={()=>visit('learn',undefined,true)}
              title={nextTopic?nextTopic.label+' · '+upcoming?.title:upcoming?.title}>
              <span>{nextTopic?'Next topic':action}</span>
              {nextTopic&&<span className="sr"> · {nextTopic.label}</span>}
            </button>
            <button type="button" className="rail-results" aria-haspopup="dialog" onClick={dialogOpener(()=>show('progress'))}
              aria-label="All progress" title="View roadmap and progress"><Icon name="chart" size={18}/></button>
          </>}
        </div>
      </div>
    </div>
  </nav>;
}

function Dock({open,walk}:{open(page:LibraryPage):void; walk():void}) {
  const {atlas,current,state,active}=useBench();
  const score=overall(atlas,state.study);
  const completion=progressLabel(score);
  const saved=Object.values(state.study.artifacts);
  const shortcut=(glyph:Glyph,label:string,hint:string,action:()=>void,detail?:string)=>
    <button type="button" className={'shortcut shortcut-'+glyph} onClick={event=>{
      event.currentTarget.focus({preventScroll:true});
      action();
    }} aria-label={label+' · '+hint}>
      <span className="tile-icon" aria-hidden="true">{glyph==='chart'?<svg aria-hidden="true" viewBox="0 0 44 44" fill="none">
        <circle cx="22" cy="22" r="17" stroke="var(--control)" strokeWidth="4"/>
        <circle cx="22" cy="22" r="17" pathLength="100" stroke="currentColor" strokeWidth="4" strokeLinecap="round"
          strokeDasharray={score.ratio+' 100'} visibility={score.done?'visible':'hidden'} transform="rotate(-90 22 22)"/>
        <path d="M16 23v4m6-9v9m6-13v13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"/>
      </svg>:<Icon name={glyph} size={24}/>}</span>
      <span><b>{label}</b>{detail&&<span aria-hidden="true" className="shortcut-detail">{detail}</span>}<small>{hint}</small></span>
      {glyph==='play'&&<span className="shortcut-time" aria-hidden="true">
        {atlas.events.map((event,i)=><i key={event.id} data-past={i<=active}/>)}
      </span>}
    </button>;
  return <section className="study-dock" aria-label="Study shortcuts">
    {shortcut('diagram','Interactive diagrams',counted(atlas.directory.slices.size,'topic map'),()=>open('topics'),'Explore connected systems')}
    {shortcut('play','Animation timeline',atlas.events.length+' steps in this path',walk,'Follow the current path')}
    {shortcut('lab','Guided labs',counted(atlas.directory.slices.size,'simulation'),()=>open('labs'),'Try different inputs')}
    {shortcut('note','Saved notes',counted(saved.filter(a=>a.note).length,'note'),()=>open('notes'),'Find your annotations')}
    {shortcut('bookmark','Bookmarks',saved.filter(a=>a.bookmark).length+' saved',()=>open('bookmarks'),'Revisit a saved topic')}
    {shortcut('chart','Learning progress',completion+' complete',()=>open('progress'),'Review your skills and scores')}
    <span className="sr">Current pane · {current.pane}</span>
  </section>;
}

function Trail() {
  const {atlas,current,dispatch}=useBench();
  const [opened,show]=useState(false);
  const trigger=useRef<HTMLButtonElement>(null);
  const {trail}=current;
  useEffect(()=>{if(!trail.length)show(false);},[trail.length]);
  if(!trail.length)return null;
  return <>
    <button type="button" className="open-trail" aria-haspopup="dialog" aria-label={'Selection trail ('+trail.length+')'}
      ref={trigger} title="Selection trail" onClick={()=>{
        trigger.current?.focus({preventScroll:true});
        dispatch({type:'pause'});show(true);
      }}>
      <Icon name="clock" size={15}/><span>Trail</span>{trail.length}
    </button>
    {opened&&<Dialog title="Selection trail" close={()=>show(false)}>
      <div className="past-selections">
        <small>Most recent first · Return to any selection to continue from that step.</small>
        <ol reversed>
          {trail.map((item,index)=>{
            const path=atTrace(atlas,item.traceId);
            const prior=path.get(item.selectedId);
            const step=path.events.findIndex(e=>e.id===item.traceId);
            const visit=trail.slice(0,index+1).map(entry=>entry.selectedId+'/'+entry.traceId).join('>');
            return <li key={visit}>
              <button type="button" onClick={()=>{
                show(false);
                dispatch({type:'return',index});
                focusNextFrame(()=>{
                  const heading=document.getElementById('dossier-title');
                  (heading?.getClientRects().length?heading:document.getElementById('workbench-content'))?.focus();
                });
              }}>
                <span>
                  <small>{path.label} · Step {step+1} of {path.events.length} · {prior.kind.replaceAll('-',' ')}</small>
                  <b>{title(prior)}</b>
                </span>
                <Icon name="next" size={16}/>
              </button>
            </li>;
          }).reverse()}
        </ol>
      </div>
    </Dialog>}
  </>;
}

function ContextBar() {
  const { atlas, current, state, active, dirty, dispatch } = useBench();
  const api=current.route==='api';
  const entry=current.route==='component';
  const reading=current.route==='article'||api||entry;
  const selected = atlas.get(current.selectedId);
  const trail = current.trail;
  const count = Object.keys(current.filters).length;
  const event=atlas.events[active];
  const playing=event&&atlas.node(event.componentId);
  const scope=atlas.chapter?atlas.chapter.scope:atlas.pack.scenario.locality+' · '+atlas.pack.scenario.access+' only';
  return <section className="context-strip" data-region="context" aria-label="Workbench context">
    <div className="crumbs">
      <button type="button" aria-label="Back through selection trail" disabled={!trail.length}
        onClick={() => dispatch({ type: 'return', index: trail.length-1 })}><Icon name="back" size={16} /></button>
      <button className="workflow-name" type="button" aria-label={atlas.label+' · '+atlas.workflow.title} title={atlas.workflow.title}
        onClick={() => dispatch({ type: 'select', id: atlas.workflow.id })}>{atlas.label}</button>
      <span aria-hidden="true">›</span>
      <strong title={title(selected)}>{title(selected)}</strong>
      <Trail/>
      <InvestigationButton where="pin"/>
      {atlas.directory.catalog&&<button type="button" className="read-topic" aria-label={reading?'Return to map':'Read article'}
        title={reading?'Return to map':'Read article'} onClick={()=>{
          dispatch(reading?{type:'view',projection:current.projection}:{type:'navigate',route:'article'});
          focusAfterOpen(reading?'map':'article');
        }}>
        <Icon name={reading?'diagram':'book'} size={16}/><span>{reading?'Map':'Article'}</span>
      </button>}
    </div>
    <div className="meta">
      {state.deepLink && <span>Shared link</span>}
      <span className="scope" title={scope}>{scope}</span>
      <span className="trace-position" title={'Trace position · '+playing?.title}>
        <Icon name={state.playing?'play':'trace'} size={14}/>Trace {active+1}/{atlas.events.length}
        {playing&&<b>{playing.shortTitle}</b>}
      </span>
      <span className="context-lesson">Lesson {atlas.records.learningSteps.findIndex((s) => s.id === current.lessonId)+1}/{atlas.records.learningSteps.length}</span>
      {count > 0 && <span>{count} filters</span>}
      <span className={dirty ? 'warning' : 'edits'}>{dirty ? 'Edited' : 'Clean'}</span>
      {(current.pane==='simulation'||current.pane==='trace')&&<span className="compact-simulation" title="Simulation only. Code and traces use a teaching model.">No code runs</span>}
    </div>
    <div className="actions pane-switcher">
      {(Object.keys(tabsLabel) as (keyof typeof tabsLabel)[]).map((pane) =>
        <button type="button" key={pane} aria-pressed={pane === current.pane}
          onClick={() => dispatch(pane==='simulation' && current.lower==='model'?{type:'model'}:{ type: 'pane', pane })}>
          {pane==='architecture'&&entry?'Entry':pane==='architecture'&&api?'API':pane === 'architecture' && current.route === 'learn' ? 'Lesson' : pane==='architecture'&&reading?'Article':tabsLabel[pane]}
        </button>)}
    </div>
  </section>;
}

function Shell() {
  const { atlas, state, current, dispatch, saved, saving, locationFailed, launch } = useBench();
  useReflow();
  const { pack, manifest } = atlas;
  const components=useMemo(()=>Array.from(atlas.directory.index.values()).filter(row=>row.kind==='component').length,[atlas.directory]);
  const prefs = state.study.preferences??defaults;
  const [full,setFull] = useState(false);
  // A restored session must start with fresh transient navigation before
  // any child layout effect reads it, even on the same topic and route.
  const {readingPlaces,zoomLevels,stepTarget}=useMemo(()=>({
    generation:state.generation,
    readingPlaces:new Map() as Places,
    zoomLevels:new Map<string,number>(),
    stepTarget:{current:null} as StepDestination,
  }),[state.generation]);
  const style = {
    '--inspector-size':prefs.inspectorWidth?prefs.inspectorWidth+'px':undefined,
    '--pad-size':prefs.playgroundHeight?prefs.playgroundHeight+'px':undefined,
  } as CSSProperties;
  const [page, show] = useState<LibraryPage | null>(null);
  const pendingDestination=useRef<WorkbenchTarget|null>(null);
  function openDestination(target:WorkbenchTarget){
    pendingDestination.current=target;
    show(null);
    setFull(false);
  }
  const pendingJump=useRef<Jump|null>(null);
  function jump(target:Jump){
    pendingJump.current=target;
    show(null);
    setFull(false);
    if(target==='map'){
      dispatch(current.route==='explore'?{type:'pane',pane:'architecture'}:{type:'view',projection:current.projection});
    }else if(target==='article'||target==='lesson'){
      dispatch({type:'navigate',route:target==='article'?'article':'learn'});
    }else if(target==='dossier'||target==='sources'){
      dispatch({type:'pane',pane:'context'});
      if(target==='sources')dispatch({type:'tab',tab:'Sources'});
    }else dispatch({type:'pane',pane:target==='trace'?'trace':'simulation'});
  }
  const [investigation,setInvestigation]=useState('');
  const [pinned,pin]=useState('');
  const [story,enterStory]=useState('');
  const [office,moveOffice]=useState<OfficePosition>();
  const [system,chooseSystem]=useState<SystemCursor>();
  const [places,remember]=useState<StoryPlaces>({});
  const [experiment,setExperiment]=useState<Experiment>('cpu');
  const [program,setProgram]=useState<ProgramTarget>({id:undefined,op:undefined});
  const [listing,seekListing]=useState<ListingTarget>({});
  const [source,setSource]=useState<string>();
  const [file,setFile]=useState<FileTarget>();
  const [result,setResult]=useState<ResultTarget>();
  const [practiceId,choosePractice]=useState('');
  const practiceTarget=useMemo(()=>({id:practiceId,choose:choosePractice}),[practiceId]);
  const [tour, guide] = useState<Tour|null>(null);
  const touring=tour&&tour.generation===state.generation&&tour.topic===atlas.workflow.id&&!state.invalid;
  useEffect(()=>{if(tour&&!touring)guide(null);},[tour,touring]);
  function begin(){
    const next=startTour(atlas,state);
    show(null);
    setFull(false);
    guide(next);
    for(const action of tourView(atlas,next))dispatch(action);
  }
  const [walking, setWalking] = useState('');
  const [initialSequence,asSequence]=useState(false);
  const [practicing, setPracticing] = useState(false);
  function rebuild(id:string) {
    show(null);
    dispatch({type:'topic',id,pane:'trace'});
    asSequence(false);
    setPracticing(true);
    setWalking(id);
  }
  function walk() {
    asSequence(false);
    setPracticing(false);
    dispatch({type:'pause'});
    dispatch({type:'pane',pane:'trace'});
    setWalking(atlas.workflow.id);
  }
  useEffect(()=>{
    if (walking && (current.pane !== 'trace' || walking!==atlas.workflow.id || state.invalid)) setWalking(old=>old===walking?'':old);
  },[current.pane,state.invalid,walking,atlas.workflow.id]);
  const [finding, setFinding] = useState(false);
  const [exploration,changeTree]=useState<Exploration>();
  const [branching,branch]=useState(false);
  const [connection, setConnection] = useState<RouteChoice>();
  const [manualRoute,setManualRoute]=useState<RouteDraft>();
  const [custom,customize]=useState(false);
  function openBuilder(draft:RouteDraft){
    setManualRoute(draft);
    customize(true);
    setFinding(true);
  }
  const generation = useRef(state.generation);
  useEffect(()=>{
    if (generation.current===state.generation) return;
    generation.current=state.generation;
    setConnection(undefined);setFinding(false);setWalking('');
    setManualRoute(undefined);customize(false);choosePractice('');
    enterStory('');remember({});chooseSystem(undefined);moveOffice(undefined);
    changeTree(undefined);branch(false);
    pin('');setInvestigation('');
  },[state.generation]);
  const [applied,accept]=useState(0);
  const changing=applied!==launch.serial;
  const consumed=useRef(0);
  useLayoutEffect(()=>{
    if(launch.serial===consumed.current)return;
    consumed.current=launch.serial;
    accept(launch.serial);
    const visit=launch.visit;
    // Browser navigation also leaves activities opened with a button.
    // Keep unrelated dialogs (including an import confirmation) intact.
    if(!visit){
      show(old=>old&&['investigations','stories','office','system','experiments','programs','listings'].includes(old)?null:old);
      setWalking('');
      return;
    }
    setFull(false);setFinding(false);branch(false);guide(null);
    setSource(undefined);setFile(undefined);setResult(undefined);
    setWalking('');setPracticing(false);
    switch(visit.type){
      case 'story':case 'task':
        remember(old=>({...old,[visit.id]:visit.place}));
        enterStory(visit.id);
        if(visit.type==='task'){
          chooseSystem({mode:'tasks',topic:atlas.workflow.id.slice(9),component:current.selectedId,story:visit.id,place:visit.place});
        }
        show(visit.type==='story'?'stories':'system');
        break;
      case 'system':
        chooseSystem({mode:'parts',topic:atlas.workflow.id.slice(9),component:current.selectedId,
          story:atlas.directory.catalog?.stories[0]?.id??'',place:{index:0,choice:null}});
        show('system');break;
      case 'office':
        moveOffice({id:visit.id,variant:visit.variant,index:visit.index});show('office');break;
      case 'investigate':
        setInvestigation('workflow.'+visit.id);show('investigations');break;
      case 'experiment':
        setExperiment(visit.id);show('experiments');break;
      case 'program':
        setProgram({id:visit.id,language:visit.language,op:undefined});show('programs');break;
      case 'example':
        seekListing({id:'workflow.'+visit.id,language:visit.language});show('listings');break;
      case 'timeline':
        show(null);asSequence(visit.sequence);setWalking(atlas.workflow.id);break;
    }
  },[launch,atlas.workflow.id,atlas.directory,current.selectedId]);
  function connect(){dispatch({type:'pause'});setFinding(true);}
  const lastPane = useRef(current);
  useLayoutEffect(() => {
    const previous = lastPane.current;
    lastPane.current = current;
    if (!window.matchMedia('(width < 1199.5px)').matches) return;
    if (previous.pane === current.pane && previous.route === current.route &&
        !(current.pane === 'simulation' && previous.lower !== current.lower) &&
        !(current.pane === 'context' && previous.selectedId !== current.selectedId) &&
        !(current.pane === 'architecture' && current.route === 'learn' && previous.lessonId !== current.lessonId)) return;
    const destination = document.getElementById('workbench-content');
    const source=document.activeElement;
    if(previous.pane==='context'&&current.pane==='architecture'&&current.route==='explore'&&current.projection==='layer'){
      const anchor=CSS.escape(current.selectedId);
      const selected=destination?.querySelector<HTMLElement>(
        `.compact-layers [data-edge-id="${anchor}"],.compact-layers [data-node-id="${anchor}"]`
      );
      if(selected?.getClientRects().length){
        selected.focus({preventScroll:true});
        selected.scrollIntoView({block:'center'});
        return;
      }
    }
    destination?.scrollIntoView({block:'start'});
    const fromMenu=source?.closest('.pane-switcher,.search');
    if (source === document.body || (fromMenu&&source&&source.getBoundingClientRect().bottom<=0)) {
      if (current.pane === 'context') document.getElementById('dossier-title')?.focus({preventScroll:true});
      else destination?.focus({preventScroll:true});
    }
  }, [current]);
  // Complete the handoff after the native dialog restores its opener, in
  // the same commit as the new destination. Waiting a frame can override
  // a learner's next focus change, even a return to the same button.
  useLayoutEffect(()=>{
    const target=pendingDestination.current;
    if(!target||page||full)return;
    pendingDestination.current=null;
    focusDestination(target);
  },[page,full]);
  useLayoutEffect(()=>{
    if(!pendingJump.current||page||full)return;
    const target=pendingJump.current;
    pendingJump.current=null;
    focusJump(target);
  },[page,full]);
  function open(value: LibraryPage) { dispatch({ type: 'pause' }); setSource(undefined); setFile(undefined); setResult(undefined); show(value); }
  useEffect(() => {
    function openSearch(){
      const input=document.getElementById('global-search');
      input?.focus();
      input?.click();
    }
    function key(event: KeyboardEvent) {
      if (event.isComposing || document.querySelector('dialog[open]')) return;
      if(event.altKey){
        if(!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.repeat&&!event.defaultPrevented&&
          (event.key.toLowerCase()==='j'||event.code==='KeyJ')&&!event.getModifierState('AltGraph')){
          event.preventDefault();
          dispatch({type:'pause'});
          show('jump');
        }
        return;
      }
      if (event.key==='Escape' && full && !event.defaultPrevented) {
        dispatch({type:'pause'});
        setFull(false);
        if(document.activeElement?.closest('.map-player')){
          document.querySelector<HTMLButtonElement>('.focus-map')?.focus({preventScroll:true});
        }
        return;
      }
      if ((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='k') {
        event.preventDefault(); openSearch(); return;
      }
      if (event.ctrlKey || event.metaKey) return;
      if (event.composedPath().some((e) => e instanceof HTMLElement && (e.isContentEditable || e.matches('input, textarea, select')))) return;
      if (event.key === '/') { event.preventDefault(); openSearch(); }
      if (event.key === '?') { event.preventDefault(); dispatch({ type: 'pause' }); show('help'); }
    }
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [dispatch,full]);
  useLayoutEffect(()=>{
    if(current.pane!=='architecture')setFull(false);
  },[current.pane]);
  useEffect(()=>{
    if(!full)return;
    const narrow=matchMedia('(width < 1199.5px)');
    const leave=()=>{
      if(!narrow.matches)return;
      dispatch({type:'pause'});
      setFull(false);
    };
    narrow.addEventListener('change',leave);
    leave();
    return ()=>narrow.removeEventListener('change',leave);
  },[full,dispatch]);
  const focusLabel=full?'Restore panels':current.route==='component'?'Focus on the entry':current.route==='api'?'Focus on the reference':current.route==='article'?'Focus on the article':current.route==='learn'?'Focus on the lesson':'Focus on the map';
  // Panels rebuilt by the next trace step must stay put while someone
  // reads, pans or tabs through a control. Playback controls stay live.
  function pauseForInspection(event:{target:EventTarget}) {
    if(state.playing && event.target instanceof Element &&
      event.target.closest('#architecture-workspace, #study-inspector, #workpad .trace, .walk-body, .read-plot, .read-caption, .mp-info, .mp-steps'))dispatch({type:'pause'});
  }
  return <div onFocusCapture={pauseForInspection} onPointerDownCapture={pauseForInspection} id="top" className="shell" data-pane={current.pane} data-lower={current.lower}
    data-theme={prefs.theme} data-large={prefs.largerText} data-reduced={prefs.reduceMotion||state.reduced}
    data-map-full={full} data-dock={prefs.dock} data-topic-id={atlas.workflow.id} style={style}>
    {/* biome-ignore lint/a11y/useValidAnchor: a skip link moves focus without replacing the canonical hash. */}
    <a className="skip-link" data-region="skip" href="#workbench-content" onClick={(event) => {
      event.preventDefault(); document.getElementById('workbench-content')?.focus();
    }}>Skip to workbench</a>
    <button type="button" className="skip-link jump-skip" aria-haspopup="dialog" aria-keyshortcuts="Alt+J"
      onClick={dialogOpener(()=>open('jump'))}>Jump to pane <kbd>Alt J</kbd></button>
    <BuildRoute.Provider value={openBuilder}>
    <BranchAccess.Provider value={{started:!!exploration,open:target=>{
      dispatch({type:'pause'});
      if(target){
        const {component,topic,edge}=target;
        const next=inspectTree(connections(atlas.directory,topic),component,topic,edge);
        changeTree(previous=>previous?recordChange(previous,next):{tree:next,past:[],future:[]});
      }
      branch(true);
    }}}>
    <OfficeTarget.Provider value={position=>{if(position)moveOffice(position);open('office');}}>
    <Experiments.Provider value={value=>{setExperiment(value);open('experiments');}}>
    <Programs.Provider value={(id,op,language)=>{setProgram({id,op,language});open('programs');}}>
    <StoryTarget.Provider value={(id,place)=>{
      remember(old=>({...old,[id]:place}));
      enterStory(id);
      open('stories');
    }}>
    <SourceBrowser.Provider value={url=>{open('index');setSource(url);}}>
    <ResultBrowser.Provider value={target=>{open('index');setResult(target);}}>
    <ListingBrowser.Provider value={target=>{seekListing(target);open('listings');}}>
    <FileBrowser.Provider value={(name,focus)=>{open('index');setFile({name,focus});}}>
    <InvestigationAccess.Provider value={{pin:pinned,show:id=>{
      setInvestigation(id);open('investigations');
    }}}>
    <PracticeTarget.Provider value={practiceTarget}>
    <Header open={open} connect={connect} begin={begin} walk={walk}/>
    <Rail open={open} />
    <ContextBar />
    <button type="button" aria-pressed={full} className="focus-map" title={focusLabel}
      aria-label={focusLabel} onClick={()=>{
        if(full)dispatch({type:'pause'});
        else if(current.pane!=='architecture')dispatch({type:'reflow',pane:'architecture'});
        setFull(!full);
      }}>
      <Icon name={full?'close':'expand'} size={16}/>
    </button>
    {touring&&<GuidedTour key={tour.stage} tour={tour} change={guide} restorePanels={()=>setFull(false)}/>}
    {/* Drop all transient editor buffers, including undo, on an explicit restore or reset. */}
    <main key={'workbench-'+state.generation} id="workbench-content" data-region="main" tabIndex={-1}>
      <h1 className="sr">Encyclopedia Microsoftica · {atlas.workflow.title}</h1>
      {(state.invalid || saved.message || locationFailed) && <div className="alerts">
        {locationFailed && <div className="banner" role="status">Browser history is unavailable. The address may no longer match this view.</div>}
        {state.invalid && <div className="banner" role="alert">
          Unavailable in this pack · {state.invalid}
          <button type="button" onClick={() => dispatch({ type: 'topic', id: atlas.pack.entryWorkflowId,selectedId:atlas.pack.entryWorkflowId })}>Open file-open workflow</button>
        </div>}
        {saved.message && <div className="banner">{saved.message}<button type="button" onClick={() => open('storage')}>Review local data</button></div>}
      </div>}
      <StepTarget.Provider value={stepTarget}>
      {current.route === 'learn' ? <Learning /> : current.route==='component'&&current.entryId ?
        <ComponentEntry key={atlas.workflow.id+':'+current.entryId} id={current.entryId}/> : current.route==='api'&&atlas.directory.catalog ?
        <ApiReference key={atlas.workflow.id}/> : current.route==='article'&&atlas.directory.catalog ?
        <Article key={atlas.workflow.id} places={readingPlaces} walk={walk} browse={()=>open('index')}/> :
        <Architecture key={`architecture-${atlas.workflow.id}`} zoomLevels={zoomLevels} connect={connect}/>}
      <Divider vertical/>
      <Dossier />
      <Divider/>
      <Workpad walk={walk} key={`workpad-${atlas.workflow.id}`}><Simulator /></Workpad>
      {full&&current.route==='explore'&&<MapPlayer/>}
      </StepTarget.Provider>
      <span className="sr" aria-live="polite">{state.announcement}</span>
    </main>
    {!touring && prefs.dock && <Dock open={open} walk={walk}/>}
    <footer data-region="footer">
      <span><i aria-hidden="true" />Windows atlas ready</span>
      <div id="editor-state"/>
      <span className="edition" data-content-digest={manifest.digest} data-atlas-digest={atlas.directory.digest}
        title={'Atlas · '+atlas.directory.digest+'\n'+pack.packId+'@'+pack.version+' · '+manifest.digest}>
        App {atlas.directory.catalog?.version ?? pack.appVersion} · {atlas.directory.slices.size} topics
        {atlas.directory.catalog&&<> · {components} components · {atlas.directory.allEdges.length} links</>}
        <span className="sr"> · {atlas.directory.digest.slice(0,19)}… · {pack.packId}@{pack.version} · Schema {manifest.schemaVersion} · {manifest.digest.slice(0,19)}…</span>
      </span>
      <span>{saving ? 'Saving…' : saved.mode === 'durable' ? 'Local only' : saved.mode==='portable'?import.meta.env.MODE==='pages'?'Web · this tab only':'Portable · this tab only':saved.mode}</span>
    </footer>
    {!changing && walking && <Walkthrough key={'walk-'+applied} initialSequence={initialSequence} practice={practicing} close={()=>{dispatch({type:'pause'});setWalking('');}}/>}
    {changing&&launch.visit?null:page==='jump'?<PaneJump choose={jump} close={()=>show(null)}/>:
      page==='investigations'?<Dialog key={'investigation-'+applied} title="Investigations" close={()=>show(null)}>
      <Enhancement loading={<p role="status">Finding the question…</p>}
        fallback={<p role="alert">The question could not load. Its activities are also available from Guided labs and Learning paths.</p>}>
        <Investigations id={investigation||pinned||atlas.workflow.id} pin={pin} choose={setInvestigation} close={()=>show(null)} rebuild={rebuild}/>
      </Enhancement>
    </Dialog>:page==='office'?<Dialog key={'office-'+applied} title="Windows infrastructure" close={()=>show(null)}>
      <Enhancement loading={<p role="status">Drawing the office…</p>}
        fallback={<p role="alert">The diagram could not load. Explore the server and networking sections in the index.</p>}>
        <Infrastructure position={office} move={moveOffice} system={()=>open('system')} close={openDestination}/>
      </Enhancement>
    </Dialog>:page==='system'?<Dialog key={'system-'+applied} title="Windows system view" close={()=>show(null)}>
      <Enhancement loading={<p role="status">Drawing the Windows system…</p>}
        fallback={<p role="alert">The system view could not load. Browse the same topics in the encyclopedia index.</p>}>
        <SystemView cursor={system} move={chooseSystem} close={openDestination}
          lastStory={story} places={places} remember={(id,place)=>remember(old=>({...old,[id]:place}))}/>
      </Enhancement>
    </Dialog>:page==='stories'?<Dialog key={'stories-'+applied} title="Windows stories" close={()=>show(null)}>
      <Enhancement loading={<p role="status">Opening Windows stories…</p>}
        fallback={<p role="alert">Stories could not load. Each topic is also available in the encyclopedia index.</p>}>
        <Stories id={story} select={enterStory} places={places} move={(id,position)=>remember(old=>({...old,[id]:position}))}
          close={openDestination}/>
      </Enhancement>
    </Dialog>:page&&<Library key={page+(['listings','experiments','programs'].includes(page)?applied:'')} page={page} close={() => show(null)} open={open} begin={begin} experiment={experiment} program={program} listing={listing}
      file={file} source={source} result={result} rebuild={rebuild}/>}
    </PracticeTarget.Provider>
    </InvestigationAccess.Provider>
    </FileBrowser.Provider>
    </ListingBrowser.Provider>
    </ResultBrowser.Provider>
    </SourceBrowser.Provider>
    </StoryTarget.Provider>
    </Programs.Provider>
    </Experiments.Provider>
    </OfficeTarget.Provider>
    {finding && (custom&&manualRoute?<Enhancement loading={<p role="status" className="sr">Loading route builder…</p>}
      fallback={<Dialog title="Route builder unavailable" close={()=>setFinding(false)}>
        <p role="alert">The route builder could not load.</p>
        <button type="button" onClick={()=>customize(false)}>Find a shortest route</button>
      </Dialog>}>
      <RouteBuilder draft={manualRoute} change={setManualRoute} close={()=>setFinding(false)} automatic={()=>customize(false)}/>
    </Enhancement>:<Connections choice={connection} change={setConnection} close={()=>setFinding(false)}
      resume={manualRoute?()=>customize(true):undefined}/>)}
    {branching&&exploration&&<Enhancement loading={<p role="status" className="sr">Preparing branch map…</p>}
      fallback={<Dialog title="Branch map unavailable" close={()=>branch(false)}>
        <p role="alert">The map did not load. Choose All connections to inspect individual relationships.</p>
      </Dialog>}>
      <BranchMap state={exploration} change={changeTree} close={()=>branch(false)}/>
    </Enhancement>}
    </BranchAccess.Provider>
    </BuildRoute.Provider>
  </div>;
}

export function AppShell(props: ShellProps) {
  const session=useSession(props);
  const first=useRef({focus:props.openingFocus,context:props.opening,shared:session.state.deepLink&&session.current.pane==='context'});
  useLayoutEffect(()=>{
    const {focus,context,shared}=first.current;
    if(!focus&&!context&&!shared)return;
    const narrow=window.matchMedia('(width < 1199.5px)').matches;
    if(shared&&narrow){
      const heading=document.getElementById('dossier-title');
      if(heading&&heading.getBoundingClientRect().bottom>window.innerHeight){
        document.getElementById('workbench-content')?.scrollIntoView({block:'start'});
        heading.focus({preventScroll:true});
      }
      return;
    }
    if(narrow&&context?.pane==='context')document.getElementById('workbench-content')?.scrollIntoView({block:'start'});
    if(!focus)return;
    const anchor=CSS.escape(focus);
    const target=document.querySelector<HTMLElement>(`main [data-node-id="${anchor}"],main [data-edge-id="${anchor}"]`);
    const heading=document.getElementById('dossier-title');
    const destination=target?.getClientRects().length?target:
      heading?.getClientRects().length?heading:document.getElementById('workbench-content');
    destination?.focus({preventScroll:true});
    if(narrow)destination?.scrollIntoView({block:'nearest'});
  },[]);
  return <SessionProvider value={session}><MapProvider value={session}><Shell /></MapProvider></SessionProvider>;
}
