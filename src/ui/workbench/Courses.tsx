import {InvestigationButton} from './InvestigationButton';
import { focusNextFrame } from './focus';
import { ExperimentButton } from './ExperimentButton';
import { ListingButton } from './ListingButton';
import type { FileTarget } from '../../domain/system-files.ts';
import type { ResultTarget } from '../../domain/results.ts';
import { lazy, useState } from 'react';
import type { Atlas } from '../../domain/atlas.ts';
import { usePages } from './CoursePages';
import type { ReviewScope } from '../../domain/review.ts';
import { Review, ReviewStart } from './Review';
import { PathProgress } from './PathProgress';
import { ProgramButton } from './ProgramButton';
import { GuideButton } from './GuideButton';
import { subjects } from '../../domain/topic-network.ts';
import { Enhancement } from './Controls';
import { byOutcome, curriculum, defaults, overall, progressLabel, type Preferences } from '../../domain/learning.ts';
import { Contents } from './Contents';
import { Icon, type Glyph } from './Icon';
import { Index, IndexSections, type Kind } from './Index';
import { useBench } from './session';

export const hotTopics:Record<string,Glyph>={
  'native':'cube','win32':'pc','com':'blocks','ipc':'dialog','security':'shield','directory':'graph',
  'network':'network','storage':'storage','drivers':'settings','graphics':'pc',
};
export const topicGlyph = (id:string):Glyph=>hotTopics[id] ??
  ({windows:'diagram','file-open':'folder',memory:'ram',boot:'chip',threads:'trace',power:'sun',
    services:'settings',console:'terminal',registry:'graph',events:'clock',virtualization:'layers',
    shell:'folder',updates:'reset',logging:'list',hardware:'chip'} as Record<string,Glyph>)[id] ?? 'book';
export type CoursePage = 'topics'|'paths'|'labs'|'progress'|'settings'|'updates'|'index';
const sections=subjects;
const TopicNetwork=lazy(()=>import('./TopicNetwork'));
const SourceIndex=lazy(()=>import('./SourceIndex'));
const ResultIndex=lazy(()=>import('./ResultIndex'));
const SystemFiles=lazy(()=>import('./SystemFiles'));
type Topic=ReturnType<typeof overall>['topics'][number];

const termKey=(value:string)=>value.normalize('NFKC').toLowerCase().trim();

function matchesTopic(atlas:Atlas,t:Topic,query:string,context='') {
  if(!query.trim())return true;
  const slice=atlas.directory.slices.get(t.id);
  const lab=slice?.chapter?.lab;
  const text=[context,t.id,t.title,t.label,t.group,slice?.call,lab?.title,lab?.task,
    ...(slice?.records.components.flatMap(c=>[c.title,...c.aliases])??[])].join(' ').normalize('NFKC').toLowerCase();
  return termKey(query).split(/\s+/).every(term=>text.includes(term));
}

function Missed({ids,open}:{ids:string[];open(id:string):void}) {
  const {atlas}=useBench();
  const {page,top,bottom}=usePages(ids,8,'missed checks','missed');
  return <>{top}{page.map(id=><button type="button" key={id} onClick={()=>open(id)}>{atlas.lesson(id).check.prompt}</button>)}{bottom}</>;
}

const PathPreview=lazy(()=>import('./PathPreview'));

function Paths({open,close}:{open(id:string):void;close():void}) {
  const {atlas,state}=useBench();
  const {paths,active,nextPath,recommendation}=curriculum(atlas,state.study);
  const [query,search]=useState('');
  const [pending,unfinished]=useState(false);
  const [preview,view]=useState<number>();
  const results=paths.flatMap((path,index)=>{
    if(pending&&path.done===path.total)return [];
    const matching=path.members.filter(t=>matchesTopic(atlas,t,query,path.title+' '+path.summary));
    return matching.length ? [{path,matching,index}] : [];
  });
  const {page,top,bottom}=usePages(results,6,'paths',JSON.stringify([query,pending]),
    query.trim()?0:results.findIndex(row=>row.path===active));
  const preferred=page.find(row=>row.path===active)?.path.title;
  const [choice,choose]=useState<{key:string;title:string|undefined}>();
  const key=JSON.stringify([query,pending,page[0]?.index]);
  const chosen=choice?.key===key?choice.title:(query.trim()?page[0]?.path.title:preferred);
  const plan=preview===undefined?undefined:paths[preview];
  function back(){
    view(undefined);
    focusNextFrame(()=>document.querySelector<HTMLButtonElement>('[data-preview-path="'+preview+'"]')?.focus());
  }
  if(plan)return <Enhancement loading={<p role="status">Preparing path preview…</p>}
    fallback={<><p role="alert">The path preview could not load. You can open individual lessons from the path list.</p>
      <button type="button" onClick={back}>Return to paths</button></>}>
    <PathPreview plan={plan} back={back} close={close} open={open}/>
  </Enhancement>;
  return <div className="paths-browser">
    <p>Each path suggests an order. You can switch topics at any time. Complete the checks in a topic to earn credit.</p>
    {recommendation?.next ? <button type="button" className="continue-path" onClick={()=>{
      if(recommendation.next) open(recommendation.next.id);
    }}>
      <Icon name="route" size={24}/>
      <span><small>Up next · {nextPath?.title}</small>{recommendation.next.title}</span><Icon name="arrow"/>
    </button> : <p className="positive">You’ve completed every path. Choose any topic to review it.</p>}
    <InvestigationButton where="path"/>
    <div className="course-search">
      <input type="search" value={query} aria-label="Find a path, topic or API" placeholder="Find a path, topic or API…"
        onChange={e=>search(e.target.value)}/>
      <div className="bar"><small role="status">{results.length} of {paths.length} paths</small>
        <label className="pending-only"><input type="checkbox" checked={pending} onChange={()=>unfinished(!pending)}/>Unfinished only</label>
      </div>{top}
    </div>
    {!results.length&&<p>No matching paths. Try another search or show all paths.</p>}
    {page.map(({path,index,matching})=>{
      const expanded=path.title===chosen;
      return <div className="path-card" key={path.title}>
        <h3>
          <button type="button" aria-expanded={expanded} aria-controls={`path-${index}`}
            onClick={()=>choose({key,title:expanded?undefined:path.title})}>
            <span className="path-marker">{path.done===path.total?<Icon name="check"/>:index+1}</span>
            <span><b>{path.title}</b><small>{path.done} of {path.total} checks passed</small>
              <progress value={path.done} max={path.total} aria-label={path.title}/></span>
            <Icon name={expanded?'up':'caret'} size={16}/>
          </button>
        </h3>
        <div id={`path-${index}`} hidden={!expanded} className="path-steps">
          <p>{path.summary}</p>
          <div className="actions">
            <button type="button" className="path-preview-open" data-preview-path={index}
              onClick={()=>view(index)}><Icon name="sequence" size={17}/>Preview path</button>
            <GuideButton selection={{title:path.title,ids:path.members.map(t=>t.id)}}/>
          </div>
          <ol>
            {path.members.map((topic,i)=>{
              const lesson=topic.next ?? atlas.directory.slices.get(topic.id)?.records.learningSteps[0];
              if(!lesson)return null;
              return <li key={topic.id}>
                <button type="button" data-destination={topic.id} onClick={()=>open(lesson.id)}
                  data-match={!!query.trim()&&matching.length<path.members.length&&matching.includes(topic)}
                  aria-current={i===path.position?'step':undefined}>
                  <Icon name={topic.done===topic.total?'check':topicGlyph(topic.id.slice(9))}/>
                  <span><b>{i+1}. {topic.label}</b><small>{topic.title}</small></span>
                  <strong>{topic.done===topic.total?'Review':topic.done?'Resume':'Start'}</strong>
                </button>
              </li>;
            })}
          </ol>
        </div>
      </div>;
    })}
    {bottom}
  </div>;
}

const skills={
  responsibility:['Component roles','Identify what a component, field or interface does.','cube'],
  sequence:['Sequence','Follow the order of events and predict the next state.','route'],
  boundary:['Boundaries','Distinguish interfaces, address spaces, limits and units.','shield'],
  trust:['Evidence','Recognize what a status, result or diagram actually proves.','book'],
} as const;

function Skills({open}:{open(id:string):void}) {
  const {atlas,state}=useBench();
  const [selected,choose]=useState('');
  const groups=byOutcome(atlas,state.study);
  const active=groups.find(it=>it.outcome===selected);
  const rows=active?[...active.review,...active.rows.filter(row=>!active.review.includes(row))]:[];
  const {page,top,bottom}=usePages(rows,6,'skill checks',selected);
  return <section aria-label="Skill progress" className="skills">
    <div className="skill-bars">
      {groups.map(({outcome,done,total,review})=>{
        const [name,,glyph]=skills[outcome];
        return <button type="button" key={outcome} data-outcome={outcome}
          aria-expanded={selected===outcome} onClick={()=>choose(selected===outcome?'':outcome)}>
          <span><Icon name={glyph} size={16}/>{name}</span>
          <strong>{done} / {total}</strong>
          <span className="earned" aria-hidden="true"><i style={{width:100*done/total+'%'}}/></span>
          {!!review.length && <small>{review.length} to review</small>}
        </button>;
      })}
    </div>
    {active ? <div className="skill-detail">
      <p>{skills[active.outcome][1]}</p>
      {top}
      <ol aria-label={skills[active.outcome][0]+' checks'}>
        {page.map(l=>{
          const attempt=state.study.attempts[l.id];
          const review=attempt && attempt.latest!==l.check.answer;
          const parent=atlas.directory.members.get(l.id)?.[0];
          const topic=parent ? atlas.directory.slices.get(parent):undefined;
          return <li key={l.id}>
            <button type="button" data-review={!!review} onClick={()=>open(l.id)}>
              <span><small>{topic?.label}</small>{l.title}</span>
              <strong>{review?'Review':attempt?.demonstrated?'Passed':'Open'}</strong>
            </button>
          </li>;
        })}
      </ol>
      {bottom}
    </div> : <small>Choose a skill to see its checks. The first correct answer earns credit. Later misses appear in your review queue.</small>}
  </section>;
}

export function Courses({page,close,rebuild,source,file,result,system}:{page:CoursePage;system():void;close():void;rebuild(id:string):void;source:string|undefined;file:FileTarget|undefined;result:ResultTarget|undefined}) {
  const {atlas,state,dispatch,saved}=useBench();
  const [section,select]=useState<Kind>(page==='index'?result?'Results':file?'Files':source?'Sources':'Articles':'Maps');
  const [query,search]=useState('');
  const [group,filter]=useState('');
  const [pending,unfinished]=useState(false);
  const [place,change]=useState(atlas.workflow.id.slice(9));
  const [byArea,organize]=useState(true);
  const contents=atlas.directory.catalog?.contents;
  const prefs=state.study.preferences??defaults;
  const [review,begin]=useState<ReviewScope>();
  const set=(changes:Partial<Preferences>)=>dispatch({type:'preferences',changes});
  const {topics,total,done,mastered,percent}=overall(atlas,state.study);
  const answer=Object.entries(state.study.attempts).filter(([key,a])=>a.latest!==atlas.lesson(key).check.answer);
  const isLabs=page==='labs';
  const locations=new Map<string,string>();
  if(section==='Maps'&&query.trim()&&contents&&(page==='topics'||page==='index')){
    for(const area of contents)for(const branch of area.sections)for(const key of branch.topics){
      locations.set('workflow.'+key,area.title+' '+branch.title);
    }
  }
  const completed=state.study.practice??{};
  const traces=state.study.traceGoals??{};
  const [drills,showDrills]=useState(false);
  const isDrill=(isLabs||page==='progress')&&drills;
  const filtered=sections.flatMap(section=>topics.filter(t=>t.group===section &&
    (!group||t.group===group) && (!pending||(isDrill?!traces[t.id]:isLabs?!completed[t.id]:t.done<t.total)) && matchesTopic(atlas,t,query,locations.get(t.id)))
    .sort((a,b)=>Number(b.id==='workflow.windows')-Number(a.id==='workflow.windows')));
  // An exact name should stay reachable on page one even when the same
  // words appear in many component aliases or other paths.
  const key=termKey(query);
  const rank=(t:Topic)=>{
    if([t.id,t.title,t.label].some(name=>termKey(name)===key))return 2;
    const slice=atlas.directory.slices.get(t.id);
    return [slice?.call,slice?.chapter?.lab.title].some(name=>name&&termKey(name)===key)?1:0;
  };
  if(key)filtered.sort((a,b)=>rank(b)-rank(a));
  const pages=usePages(filtered,isLabs?6:8,isDrill?'traces':isLabs?'labs':'topics',JSON.stringify([page,query,group,pending,drills]));
  if(page==='settings') return <div className="personal">
    <p>Personalize this browser. Your reading preferences travel with an exported learning record.</p>
    <fieldset><legend>Appearance</legend><div className="actions">
      {(['dark','light','contrast'] as const).map((theme,i)=><button type="button" key={theme}
        aria-pressed={theme===prefs.theme} onClick={()=>set({theme})}>{['Midnight','Daylight','High contrast'][i]}</button>)}
    </div></fieldset>
    {(['largerText','reduceMotion','labels','dock','plainEditor'] as const).map((key,i)=><label key={key}>
      <input type="checkbox" checked={prefs[key]} onChange={()=>set({[key]:!prefs[key]})}/>
      {['Larger reading text','Use manual steps and reduce motion','Show map subtitles and previews','Show study shortcuts','Use the plain text code editor'][i]}
    </label>)}
    {state.reduced && <small>Your system prefers reduced motion. Playback stays manual.</small>}
    <fieldset className="sizing"><legend>Desktop panes</legend>
      <label>Inspector width · {prefs.inspectorWidth?Math.max(360,prefs.inspectorWidth)+' px':'Auto'}
        <input type="range" min={360} max={520} step={10} value={Math.max(360,prefs.inspectorWidth??360)}
          onChange={e=>set({inspectorWidth:e.target.valueAsNumber})}/></label>
      <label>Playground height · {prefs.playgroundHeight?prefs.playgroundHeight+' px':'Auto'}
        <input type="range" min={180} max={600} step={10} value={prefs.playgroundHeight??260}
          onChange={e=>set({playgroundHeight:e.target.valueAsNumber})}/></label>
      <small>Panes adapt to the available screen size. Smaller screens switch between one pane at a time.</small>
      <button type="button" onClick={()=>set({inspectorWidth:undefined,playgroundHeight:undefined})}>Use automatic pane sizes</button>
    </fieldset>
    <button type="button" onClick={()=>set({...defaults,inspectorWidth:undefined,playgroundHeight:undefined})}>Restore display defaults</button>
  </div>;
  const openLesson=(id:string)=>{
    close();
    dispatch({type:'lesson',id});
    focusNextFrame(()=>document.getElementById('learning-preview')?.focus());
  };
  if(page==='paths') return <Paths open={openLesson} close={close}/>;
  if(review)return <Review scope={review} open={openLesson} end={()=>{
    begin(undefined);
    focusNextFrame(()=>document.querySelector<HTMLButtonElement>('.review-start button')?.focus());
  }}/>;
  const next=page==='updates'?curriculum(atlas,state.study).recommendation?.next:undefined;
  if(page==='updates')return <div className="column">
    <h3>Continue learning</h3>
    {next ? <button type="button" onClick={()=>openLesson(next.id)}>{next.title}<Icon name="next"/></button>
      : <p>All paths are complete.</p>}
    <h3>Review queue · {answer.length}</h3>
    <ReviewStart begin={begin}/>
    <p>Questions you missed on your latest attempt appear here. A correct retry clears the item.</p>
    <Missed ids={answer.map(([id])=>id)} open={openLesson}/>
    <small>{saved.message || 'Your review queue is local to this learning profile.'}</small>
  </div>;
  const isMap=page==='topics'||page==='index';
  const switcher=isMap&&<IndexSections kind={section} select={select}/>;
  if(section==='Results')return <div className="course-browser" data-results="">
    {switcher}
    <Enhancement loading={<p role="status">Finding result examples…</p>}
      fallback={<p role="alert">The results index could not load. Open a topic in Labs to try its inputs.</p>}>
      <ResultIndex initial={result} close={close}/>
    </Enhancement>
  </div>;
  if(section==='Files')return <div className="course-browser">
    {switcher}
    <Enhancement loading={<p role="status">Indexing Windows files…</p>}
      fallback={<p role="alert">The file index could not load. Choose Components to browse Windows by role.</p>}>
      <SystemFiles initial={file} close={close}/>
    </Enhancement>
  </div>;
  if(section==='Sources')return <div className="course-browser">
    {switcher}
    <Enhancement loading={<p role="status">Indexing sources…</p>}
      fallback={<p role="alert">The source index could not load. Use the Sources tab in the inspector to read citations.</p>}>
      <SourceIndex initial={source} close={close}/>
    </Enhancement>
  </div>;
  if(section==='Atlas')return <div className="course-browser">
    {switcher}
    <Enhancement loading={<p role="status">Drawing topic connections…</p>}
      fallback={<p role="alert">The topic diagram is unavailable. Use Maps or Components to explore the index.</p>}>
      <TopicNetwork close={close}/>
    </Enhancement>
  </div>;
  if(isMap&&section!=='Maps')return <div className="course-browser">
    {switcher}<Index key={section} kind={section} close={close}/>
  </div>;

  const directory=isMap&&contents&&byArea&&!key&&!group;
  function reveal(id:string){
    search('');
    filter('');
    organize(true);
    change(id.slice(9));
    focusNextFrame(()=>{
      const row=document.querySelector<HTMLButtonElement>('.shelf-link[aria-pressed=true]');
      row?.focus({preventScroll:true});
      row?.scrollIntoView({block:'nearest'});
    });
  }
  const goals=<>
    <InvestigationButton where="labs"/>
    <ProgramButton/>
    <ListingButton browse/>
    {isLabs&&<ExperimentButton browse/>}
    <div className="practice-meter">
      <div className="bar"><b>Lab goals</b><span>{Object.keys(completed).length} of {topics.length} met</span></div>
      <progress aria-label="Practice goals met" max={topics.length} value={Object.keys(completed).length}/>
      <small>Code guide practice counts separately from knowledge checks.</small>
    </div>
  </>;
  return <div className="course-browser" data-directory={!!directory} data-progress={page==='progress'}>
    {switcher}
    {isLabs&&<>
      <p>Choose a lab and open its Code guide. Read the example, follow the call, then change an input and simulate it to reach the practice goal.</p>
      {goals}
    </>}
    {page==='progress'&&<div className="score-layout">
      <PathProgress open={openLesson} close={close} rebuild={rebuild}/>
      <div className="score-all">
        <div className="progress-brief">
          <strong>{progressLabel({done,percent})}</strong><div><b>{done} / {total} checks passed</b><progress value={done} max={total} aria-label="Overall progress"/>
            <small>{mastered} of {topics.length} topics complete · Retrying keeps credit</small></div>
        </div>
        <Skills open={openLesson}/>
        <ReviewStart begin={begin} compact/>
        {goals}
      </div>
    </div>}
    {!isMap&&<div className="rebuild-switch">
      <div><button type="button" aria-pressed={!drills} onClick={()=>showDrills(false)}>{isLabs?'Code labs':'Lessons'}</button>
        <button type="button" aria-pressed={drills} onClick={()=>showDrills(true)}><Icon name="route" size={16}/>Rebuild trace</button></div>
      <span>{Object.keys(traces).length} of {topics.length} traces recalled</span>
      {drills&&<small>Choose the next component at each step. Retry links that needed help until you can recall them all. Trace goals count separately.</small>}
    </div>}
    <div className="course-filters">
      <input type="search" maxLength={100} placeholder="Find a topic or API…" value={query} aria-label="Find a topic or API" onChange={e=>search(e.target.value)}/>
      <select aria-label="Topic group" value={group} onChange={e=>filter(e.target.value)}>
        <option value="">All groups</option>
        {sections.filter(section=>topics.some(t=>t.group===section)).map(section=><option value={section} key={section}>{section}</option>)}
      </select>
      {isMap&&contents&&(key||group?
        <button className="reset-area" type="button" onClick={()=>reveal(atlas.workflow.id)}>
          <Icon name="reset" size={15}/>Clear filters</button> :
        <div className="arrange-topics">
          <button type="button" aria-pressed={byArea} onClick={()=>organize(true)}><Icon name="layers" size={15}/>By area</button>
          <button type="button" onClick={system}><Icon name="pc" size={15}/>System</button>
          <button type="button" aria-pressed={!byArea} onClick={()=>organize(false)}><Icon name="list" size={15}/>List</button>
        </div>)}
    </div>
    {directory&&contents?<Contents areas={contents} topics={topics} selected={place} change={change} close={close}/> : <>
    <div className="bar"><small role="status">{filtered.length} of {topics.length} topics</small>
      {!isMap&&<label className="pending-only"><input type="checkbox" checked={pending} onChange={()=>unfinished(!pending)}/>Unfinished only</label>}</div>
    {pages.top}
    {Array.from(new Set(pages.page.map(t=>t.group))).map(section=>{
      const list=pages.page.filter(t=>t.group===section);
      if(!list.length)return null;
      return <div key={section} className="course-section"><h3>{section}</h3>{list.map(t=>{
        const s=atlas.directory.slices.get(t.id);
        if(!s)return null;
        const lab=s.chapter?.lab;
        return <div className="topic-option" key={t.id}><button type="button" data-destination={t.id} className="course" onClick={()=>{
          if(isDrill){rebuild(t.id);return;}
          if(isMap||isLabs){
            close();
            dispatch({type:'topic',id:t.id,pane:isLabs?'simulation':'architecture',
              ...(isLabs && lab ? {selectedId:'component.'+lab.at}:{})});
          } else openLesson(t.next?.id ?? s.records.learningSteps[0]?.id ?? '');
        }}>
          <Icon name={topicGlyph(t.id.slice(9))} size={21}/>
          <span><b>{isLabs&&!drills ? lab?.title??'Open a local file' : t.label}</b>
            <small>{isDrill?t.title:isLabs?s.call:t.title}</small>
            {isDrill ? <small>{s.records.traceEvents.length-1} connections</small> : isLabs && <small>{lab?.task ?? 'Compare exclusive access with a shared read.'}</small>}
          </span>
            <strong className={(isDrill?traces[t.id]:isLabs?completed[t.id]:t.done===t.total)?'positive':''}>
              {isMap?s.records.components.length+' nodes':isDrill?traces[t.id]?'Recalled':'Start':isLabs?completed[t.id]?'Goal met':'Try lab':t.done+' / '+t.total}
            </strong>
          <Icon name="arrow" size={15}/>
        </button>
        {isMap&&contents&&<button type="button" className="shelf-locate" title="Show in directory" aria-label={'Show '+t.label+' in directory'} onClick={()=>reveal(t.id)}><Icon name="layers" size={17}/></button>}
        </div>;
      })}</div>;
    })}
    {pages.bottom}
    {!filtered.length && <p>No matches. Try another topic or change the filters.</p>}
    </>}
  </div>;
}
