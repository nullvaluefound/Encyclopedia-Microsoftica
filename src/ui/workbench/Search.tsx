import type {LibraryPage} from './Library';
import {lookupLink} from '../../application/link-preview.ts';
import {localAddress} from '../../application/activity-link.ts';
import {InvestigationAccess} from './InvestigationButton';
import {OfficeTarget} from './OfficeButton';
import { Experiments, experiments } from './ExperimentButton';
import { ListingBrowser, listingNames } from './ListingButton';
import { useContext, useEffect, useMemo, useRef, useState } from 'react';
import { StoryTarget } from './RelatedStories';
import { ResultBrowser } from './ResultButton';
import { FileBrowser } from './FileButton';
import { Programs } from './ProgramButton';
import { excerpt, search, type Match } from '../../domain/lookup.ts';
import { statement } from '../../domain/simulation/program.ts';
import { Icon } from './Icon';
import { matchedPart } from '../../domain/reference.ts';
import { flushSync } from 'react-dom';
import { focusDestination } from './focus';
import { useBench } from './session';

const pageSize=25;
function Highlight({source,query,limit}:{source:string;query:string;limit?:number}){
  const {before,match,after}=excerpt(source,query,limit);
  return <>{before}{match&&<mark>{match}</mark>}{after}</>;
}

function Result({item,query}:{item:Match;query:string}){
  const {atlas}=useBench();
  const {id,title,lab,field,kind,alias,detail}=item;
  const summary=item.explanation;
  const slice=atlas.directory.slices.get(id);
  const here=atlas.indexed.has(id);
  const topic=here?atlas.label:atlas.directory.slices.get(atlas.directory.members.get(id)?.[0]??'')?.label;
  const scope=atlas.get(id).applicability.scenario;
  const actual=field==='Keyword'&&!detail.toLowerCase().includes(query.trim().toLowerCase())?'':detail;
  if(kind==='investigation')return <>
    <small>Investigation · {slice?.label}</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    <span className="lookup-excerpt"><Highlight source={slice?.call??''} query={query}/> · Practice, recall and compare</span>
  </>;
  if(item.office)return <>
    <small>Infrastructure · Office network{item.office.branch&&' · '+item.office.branch}</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    <span className="lookup-excerpt">{item.office.question}</span>
  </>;
  if(item.experiment)return <>
    <small>Interactive experiment · Simulation only</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    <span className="lookup-excerpt">{experiments[item.experiment].summary}</span>
  </>;
  if(kind==='result')return <>
    <small>Lab results · {item.topicCount===1?topic:item.topicCount+' topics'}</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    <small>See the input, explanation and example</small>
  </>;
  if(kind==='listing')return <>
    <small>Complete example · {item.requested?listingNames[item.requested]:'Five languages'}</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    <small><Highlight source={slice?.call??''} query={query}/> · Windows output</small>
  </>;
  if(kind==='file')return <>
    <small>Windows files · {item.aliases[1]}</small>
    <span className="lookup-title"><Highlight source={title} query={query}/></span>
    {summary&&<span className="lookup-excerpt lookup-summary">{summary}</span>}
    {item.fileFocus?<small>{item.fileFocus.op?'Lab call':'API'} · <Highlight source={item.fileFocus.call} query={query}/></small>:
      !summary&&<small>{atlas.node(id).title}</small>}
    {actual&&!summary&&<span className="lookup-excerpt"><Highlight source={actual} query={query}/></span>}
  </>;
  if(item.story)return <>
    <small>Windows story · Step {item.story.place.index+1} · {item.story.label}</small>
    <span className="lookup-title"><Highlight source={title} query={query} limit={164}/></span>
    {actual&&<span className="lookup-excerpt"><Highlight source={actual} query={query}/></span>}
  </>;
  if(kind==='language-example'){
    const parent=atlas.directory.slices.get(atlas.directory.members.get(id)?.[0]??'');
    return <>
      <small>Code preview · {title}</small>
      <span className="lookup-title"><Highlight source={parent?.call??title} query={query}/></span>
      <small>{topic}{scope!==topic&&scope!==title?' · '+scope:''}</small>
    </>;
  }
  if(kind==='program'){
    if(item.palette){
      const {language,operation}=item.palette;
      if(!language)return <>
        <small>Multi-call lab · {operation.name}</small>
        <span className="lookup-title">{title}</span>
        <span className="lookup-excerpt">{operation.label} · {operation.guidance}</span>
      </>;
      const label=slice?.records.languageExamples.find(e=>e.language===language)?.title;
      return <>
        <small>Multi-call lab · {label} · {operation.name}</small>
        <span className="lookup-title">{title}</span>
        <span className="lookup-excerpt"><Highlight source={statement(operation,language)} query={operation.name}/></span>
      </>;
    }
    const program=atlas.directory.catalog?.programs.find(p=>p.id===slice?.chapter?.id);
    return <>
    <small>Multi-call lab · {topic}</small>
    <span className="lookup-title"><Highlight source={title} query={query} limit={164}/></span>
    {actual?<span className="lookup-excerpt"><Highlight source={actual} query={query}/></span>:
      <small>{[...new Set(program?.calls.map(c=>c.name))].join(' · ')}</small>}
    </>;
  }
  return <>
    <small>{lab?(slice?.chapter?.lab.helper?'Teaching helper · ':'Open API lab · ')+slice?.call:
      (kind==='api'?(slice?.chapter?.lab.helper?'Helper reference':'API reference'):kind.replaceAll('-',' '))+' · '+field+(alias?' · '+alias:'')}</small>
    <span className="lookup-title">{actual&&!summary?title:<Highlight source={title} query={query} limit={164}/>}</span>
    {summary?<span className="lookup-excerpt lookup-summary">{summary}</span>:
      actual&&<span className="lookup-excerpt"><Highlight source={actual} query={query}/></span>}
    <small>{topic}{scope!==topic&&scope!==title?' · '+scope:''}</small>
  </>;
}
const destinations=[
  ['topics','Interactive diagrams','Explore the architecture maps by topic.','all topics','topics','topic maps'],
  ['timeline','Animation timeline','Play the current trace or walk through it step by step.','timeline','walkthrough'],
  ['labs','Guided labs','Pick a Windows call to try with different inputs.','labs'],
  ['notes','Saved notes','Read your annotations or return to a topic.','my notes','notes'],
  ['bookmarks','Bookmarks','Return to a saved component.','my bookmarks'],
  ['progress','Learning progress','See your results and what to practise next.','study progress','progress'],
  ['paths','Learning paths','Follow a sequence of related topics.','paths'],
  ['glossary','Glossary','Look up a Windows term and its definition.'],
  ['index','Encyclopedia index','Browse APIs, files, results and references.','index'],
  ['system','Windows system view','See how the parts of a Windows system connect.','system view'],
  ['office','Office network','Follow a request through the example network.','explore infrastructure'],
  ['help','Workbench help','Learn the controls and keyboard shortcuts.','keyboard shortcuts','help'],
  ['jump','Jump to pane','Move the focus to a part of the workbench.'],
  ['settings','Display settings','Change the appearance of the workbench.'],
  ['updates','Study reminders','Find unfinished study activities.'],
  ['storage','Learning state','Review your data or export a backup.','save / load','export changes'],
  ['experiments','Interactive experiments','Change a running simulation and watch the effect.'],
  ['listings','Complete examples','Compare code and recorded results across languages.'],
  ['programs','Multi-call labs','Build and step through a sequence of calls.'],
  ['stories','Windows stories','Follow a Windows event and choose the next step.'],
] as const satisfies readonly (readonly [LibraryPage|'timeline',string,string,...string[]])[];
type Shortcut={shortcut:typeof destinations[number][0];category:'Workbench';title:string;detail:string};

function destination(value:string):Shortcut|undefined{
  const text=value.trim().toLowerCase().replace(/\s+/g,' ').replace(/[?!.]+$/,'');
  const name=text.replace(/^(?:show me|open|explore|go to|find|browse) (?:the )?/,'');
  for(const [shortcut,title,detail,...aliases] of destinations){
    // Bare collection names already list their individual entries.
    if(['office','stories','experiments','listings','programs'].includes(shortcut)&&text===name&&name===title.toLowerCase())continue;
    if(name===title.toLowerCase()||aliases.some(alias=>name===alias||text===alias)){
      return {shortcut,category:'Workbench',title,detail};
    }
  }
}

export function Search({openPage,connect,begin,walk}:{openPage(page:LibraryPage):void; connect():void; begin():void; walk():void}) {
  const { atlas, dispatch, openLink } = useBench();
  const plans=useContext(InvestigationAccess);
  const programs=useContext(Programs);
  const office=useContext(OfficeTarget);
  const runExperiment=useContext(Experiments);
  const showStory=useContext(StoryTarget);
  const listing=useContext(ListingBrowser);
  const showFile=useContext(FileBrowser);
  const showResult=useContext(ResultBrowser);
  const [query, type] = useState('');
  const [words, setWords]=useState(false);
  const [open, toggle] = useState(false);
  const [index, choose] = useState(0);
  const [limit, more] = useState(pageSize);
  const [category,filter]=useState('');
  const [local,restrict]=useState(false);
  const [expanded,expand]=useState(false);
  const controls=useRef<HTMLButtonElement>(null);
  const list=useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const link=useMemo(()=>lookupLink(atlas,query,localAddress(location,'')),[atlas,query]);
  const interpreted=useMemo(()=>link?{status:'limit'} as const:search(atlas,query),[atlas,query,link]);
  const shortcut=useMemo(()=>atlas.directory.catalog&&interpreted.status==='ready'?destination(query):undefined,[atlas,query,interpreted]);
  const hint=shortcut?{label:'Workbench',terms:[shortcut.title]}:interpreted.status==='ready'?interpreted.hint:undefined;
  const matches=useMemo(()=>words&&hint?search(atlas,query,true):interpreted,[atlas,query,words,hint,interpreted]);
  const suggestions=matches.status==='ready'&&!words&&!shortcut?matches.suggestions:undefined;
  const all:(Match|Shortcut)[]=matches.status!=='ready'?[]:
    shortcut&&!words?[shortcut,...matches.results]:matches.results;
  const scoped=local?all.filter(item=>!('shortcut' in item)&&(item.office?.local??item.relatedExperiment??item.fileHere??atlas.indexed.has(item.id))):all;
  const categories=new Map<string,number>();
  for(const item of scoped)categories.set(item.category,(categories.get(item.category)??0)+1);
  const results=category?scoped.filter(item=>item.category===category):scoped;
  const filtered=!link&&!!(category||local);
  function restart(){
    choose(0);more(pageSize);
    list.current?.scrollTo({top:0});
  }
  function clear(){filter('');restrict(false);expand(false);restart();}
  function newQuery(q:string){
    type(q);setWords(false);restart();expand(false);toggle(true);
    if(!q.trim())clear();
  }
  function tryQuery(text:string){
    newQuery(text);
    input.current?.focus({preventScroll:true});
  }
  function collapse(){controls.current?.focus({preventScroll:true});expand(false);}
  function showResults(){expand(false);restart();input.current?.focus({preventScroll:true});}
  const visible=results.slice(0,limit);
  const scope=hint&&!words?hint.label+' · '+hint.terms.join(' · '):'';
  const status = link?link.ok?'1 local link · Open in this tab':link.message : matches.status === 'empty' ? 'Try a component, API, lesson or term.'
    : matches.status === 'limit' ? 'Use 100 characters or fewer.'
    : matches.status === 'unavailable' ? 'Index unavailable. Browse the glossary or reload.'
    : !results.length ? filtered?'No matches in this filter.':'No matches in the Windows atlas.' :
      results.length+' '+(category|| (results.length===1?'result':'results'))+(local?' · Here':'');
  function dismiss() { input.current?.focus(); toggle(false);expand(false); }
  function followLink(){
    if(!link?.ok)return;
    dismiss();type('');clear();
    const route=link.route;
    flushSync(()=>openLink(route));
    if(link.route.visit)return;
    const dest=link.route.value.route;
    focusDestination(dest==='explore'?'context':dest==='learn'?'lesson':dest);
  }
  function activate(item:Match|Shortcut){
    if('shortcut' in item){
      dismiss();type('');clear();
      if(item.shortcut==='timeline')walk();
      else openPage(item.shortcut);
      return;
    }
    if(item.office&&office){
      dismiss();type('');clear();
      office(item.office.target);
    }else if(item.experiment&&runExperiment){
      dismiss();type('');clear();
      runExperiment(item.experiment);
    }else if(item.kind==='listing'&&listing){
      dismiss();type('');clear();
      listing({id:item.id,language:item.requested});
    }else if(item.kind==='result'&&showResult){
      dismiss();type('');clear();
      showResult({query:item.title,...(local?{topic:atlas.workflow.id}:{})});
    }else if(item.kind==='file'&&showFile){
      dismiss();type('');clear();
      showFile(item.title,item.fileFocus);
    }else if(item.story){
      dismiss();type('');clear();
      showStory?.(item.story.id,item.story.place);
    }else select(item.id,item.lab,item.kind,item.palette,item.term);
  }
  function select(id:string,lab=false,kind='',palette?:Match['palette'],term?:string) {
    const item = atlas.get(id);
    dismiss();
    type('');
    clear();
    if(kind==='investigation'){plans?.show(id);return;}
    if(kind==='program'){
      programs?.(atlas.directory.slices.get(id)?.chapter?.id,palette?.operation.op,palette?.language);
      return;
    }
    if(kind==='api'){
      const anchor=atlas.directory.slices.get(id)?.anchor;
      if(anchor)flushSync(()=>dispatch({type:'topic',id,selectedId:anchor,route:'api',pane:'architecture',apiPart:matchedPart(atlas,id,term??query)}));
      focusDestination('api');
      return;
    }
    if(kind==='article'){
      flushSync(()=>dispatch({type:'topic',id,route:'article'}));
      focusDestination('article');
      return;
    }
    const slice=atlas.directory.slices.get(id);
    if(lab && slice) {
      // Move focus with the route. A learner can re-enter this same search
      // field before the next paint without producing another focus event.
      flushSync(()=>dispatch({type:'topic',id,selectedId:slice.anchor,pane:'simulation'}));
      focusDestination('editor');
      return;
    }
    if(item.kind==='language-example'){
      dispatch({type:'select',id});
      dispatch({type:'tab',tab:'Code'});
      return;
    }
    dispatch(item.kind === 'learning-step' ? { type: 'lesson', id } :
      item.kind==='workflow' ? {type:'topic',id} : { type: 'select', id });
  }
  const currentResult=link?.ok?link:results[index];
  useEffect(() => {
    if(!open||expanded||!currentResult)return;
    const row=pop.current?.querySelector(`#match-${index}`);
    if(window.matchMedia('(max-height:410px)').matches){
      // Make room for the first match at high zoom without moving the search
      // field during a pointer press or when a dialog gives back focus.
      input.current?.scrollIntoView({block:'start'});
    }
    row?.scrollIntoView({block:'nearest'});
  }, [index,open,expanded,currentResult]);
  return <search className="search" onKeyDown={e=>{if(e.key==='Escape'){
    if(open)e.stopPropagation();
    if(expanded)collapse();else dismiss();
  }}}
    onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)){toggle(false);expand(false);} }}>
    <Icon name="search" />
    <input id="global-search" role="combobox" ref={input} autoComplete="off" aria-autocomplete="list"
      aria-label="Search the atlas" placeholder="Search components, APIs, lessons…" value={query}
      aria-controls="search-results" aria-expanded={open&&!expanded} spellCheck={false}
      aria-activedescendant={open&&!expanded&&currentResult ? `match-${index}` : undefined}
      onFocus={e=>{
        dispatch({type:'pause'});
        // Returning from a modal restores the input without covering the page again.
        if(e.relatedTarget instanceof HTMLElement&&!e.relatedTarget.closest('dialog'))toggle(true);
        expand(false);
      }} onClick={() => toggle(true)}
      onChange={e=>newQuery(e.target.value)}
      onKeyDown={(event) => {
        if(event.nativeEvent.isComposing)return;
        if(!open&&['Enter','ArrowDown','ArrowUp'].includes(event.key)){
          event.preventDefault();toggle(true);return;
        }
        if(event.key==='Enter'&&open&&link?.ok){event.preventDefault();followLink();return;}
        if(event.key==='Enter'&&open&&results[index]){
          event.preventDefault();
          const item=results[index];
          activate(item);
        }
        if(event.altKey&&event.key==='ArrowDown'&&controls.current){
          event.preventDefault();toggle(true);expand(true);controls.current.focus();return;
        }
        if (['ArrowDown','ArrowUp'].includes(event.key) && results.length) {
          event.preventDefault();expand(false); toggle(true);
          const next=index+(event.key==='ArrowDown'?1:-1);
          if(next===visible.length && next<results.length) more(limit+pageSize);
          choose(next<0?visible.length-1:next%results.length);
        }
      }} />
    {query ? <button type="button" aria-label="Clear search" onClick={() => { newQuery('');input.current?.focus(); }}><Icon name="close" /></button> : <kbd>Ctrl K</kbd>}
    <div hidden={!open} className="search-pop" data-question={!!hint} ref={pop}>
      <div className="lookup-head">
        <p role="status">{status}{scope&&<span className="sr"> · {scope}</span>}{!!suggestions?.length&&<span className="sr"> · Did you mean {suggestions.join(' or ')}?</span>}</p>
        {matches.status==='ready'&&(all.length>0||filtered)&&<button className="lookup-toggle" type="button" ref={controls}
          aria-expanded={expanded} aria-label="Filter search results" title="Filter results (Alt + Down)"
          onMouseDown={e=>e.preventDefault()} onClick={e=>{e.currentTarget.focus({preventScroll:true});expand(!expanded);}}>
          <Icon name="filter" size={15}/><span>{filtered?'Filtered':'Filter'}</span></button>}
      </div>
      {!!hint&&!expanded&&<button type="button" className="lookup-intent"
        onMouseDown={e=>e.preventDefault()} onClick={()=>{setWords(!words);clear();input.current?.focus({preventScroll:true});}}>
        <span>{words?'Words only':scope}</span>
        <b>{words?'Use question':'Words only'}</b>
      </button>}
      {!!suggestions?.length&&!filtered&&!expanded&&<div className="lookup-suggestions">
        <span>Did you mean</span>
        {suggestions.map(name=><button type="button" key={name} onMouseDown={e=>e.preventDefault()}
          onClick={()=>tryQuery(name)}>{name}</button>)}
      </div>}
      {expanded&&<div className="lookup-filters">
        <button type="button" aria-pressed={local} className="lookup-local" onMouseDown={e=>e.preventDefault()}
          onClick={()=>{restrict(!local);filter('');restart();}}>This topic only · {atlas.label}</button>
        <div>
          <button type="button" aria-pressed={!category} onMouseDown={e=>e.preventDefault()}
            onClick={()=>{filter('');showResults();}}>All types · {scoped.length}</button>
          {[...categories].sort(([a],[b])=>a.localeCompare(b,'en')).map(([name,count])=>
            <button type="button" key={name} aria-pressed={name===category} onMouseDown={e=>e.preventDefault()}
              onClick={()=>{filter(name);showResults();}}>{name} · {count}</button>)}
        </div>
        <button type="button" onMouseDown={e=>e.preventDefault()}
          onClick={()=>{clear();input.current?.focus();}}>Clear search filters</button>
      </div>}
      {!results.length&&filtered&&!expanded&&<button type="button" onMouseDown={e=>e.preventDefault()}
        onClick={()=>{clear();input.current?.focus();}}>Clear search filters</button>}
      {matches.status==='empty' && <div className="search-guide">
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();openPage('topics');}}>
          <Icon name="diagram"/>Explore all topics</button>
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();openPage('index');}}>
          <Icon name="book"/>Browse encyclopedia index</button>
        {!!atlas.directory.catalog?.contents.length&&<button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();openPage('system');}}>
          <Icon name="pc"/>Explore the system visually</button>}
        {!!atlas.directory.catalog?.infrastructure.length&&office&&<button type="button" onMouseDown={e=>e.preventDefault()}
          onClick={()=>{dismiss();office();}}><Icon name="network"/>Explore infrastructure</button>}
        {!!atlas.directory.catalog?.stories.length&&<button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();openPage('stories');}}>
          <Icon name="stories"/>Explore Windows stories</button>}
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();connect();}}>
          <Icon name="route"/>Connect two components</button>
        {!!atlas.directory.catalog?.chapters.length&&runExperiment&&<button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>tryQuery('Interactive experiments')}>
          <Icon name="lab"/>Interactive experiments</button>}
        {atlas.directory.catalog&&plans&&<button type="button" onMouseDown={e=>e.preventDefault()}
          onClick={()=>{dismiss();plans.show(plans.pin||atlas.workflow.id);}}>
          <Icon name="compass"/>{plans.pin?'Resume investigation':'Investigate this topic'}</button>}
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>select(atlas.workflow.id,true)}>
          <Icon name="lab"/>Try {atlas.call} in the lab</button>
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>select(atlas.entry.id)}>
          <Icon name="book"/>{atlas.entry.title}</button>
        {atlas.directory.catalog&&<div className="lookup-try">
          <small>Try a question</small>
          {['What is a file handle?','User mode vs kernel mode','Read a file in Rust','Which DLL exports ReadFile?'].map(phrase=>
            <button type="button" onMouseDown={e=>e.preventDefault()} key={phrase} onClick={()=>tryQuery(phrase)}>{phrase}</button>)}
        </div>}
        <p className="lookup-paste"><Icon name="link" size={15}/>Paste a local link or #/ fragment to open it here.</p>
        <button type="button" onMouseDown={e=>e.preventDefault()} onClick={()=>{dismiss();begin();}}>
          <Icon name="compass"/>Start workbench tour</button>
      </div>}
      {/* WebKit blurs the input before it dispatches a pointer click on a button.
          Keep the popup mounted through that click. Tab still moves focus. */}
      {!link&&!results.length&&!expanded && <button type="button" onMouseDown={(e) => e.preventDefault()}
        onKeyDown={(e) => { if (e.key === 'Escape') dismiss(); }}
        onClick={() => { dismiss(); openPage('glossary'); }}>Browse glossary</button>}
      <div id="search-results" ref={list} role="listbox" aria-label="Atlas results">
        {link?.ok&&<button type="button" className="lookup-link" id="match-0" role="option" aria-selected="true"
          tabIndex={-1} onMouseDown={e=>e.preventDefault()} onClick={followLink}>
          <small><Icon name="link" size={15}/>{link.kind}</small>
          <span className="lookup-title">{link.caption}</span>
          <span className="lookup-excerpt">{link.context}</span>
        </button>}
        {visible.map((item,i) => <button type="button" role="option" id={`match-${i}`} key={'shortcut' in item?'workbench-'+item.shortcut:item.kind+(item.kind==='file'||item.kind==='result'?item.title:item.office?.target.id??item.story?.id??item.id)}
          aria-setsize={results.length} aria-posinset={i+1} tabIndex={-1} aria-selected={i === index}
          onMouseDown={(e) => e.preventDefault()} onClick={() => activate(item)}>
          {'shortcut' in item?<><small>Workbench</small>
            <span className="lookup-title">{item.title}</span>
            <span className="lookup-excerpt">{item.detail}</span>
          </>:<Result item={item} query={item.term??query}/>}
        </button>)}
      </div>
      {visible.length<results.length && <button type="button" className="more-matches"
        onMouseDown={e=>e.preventDefault()} onClick={()=>{
          input.current?.focus();choose(limit);more(limit+pageSize);
        }}>Show more · {visible.length} of {results.length}</button>}
    </div>
  </search>;
}
