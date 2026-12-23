import {ActivityLink} from './ActivityLink';
import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { labPreset } from '../../application/workbench.ts';
import { atlasFor, type Atlas } from '../../domain/atlas.ts';
import { labLanguages, type Listing } from '../../domain/content/catalog-schema.ts';
import type { Language } from '../../domain/simulation/recognizer.ts';
import { PresetPrompt } from './PresetPrompt';
import { dialogOpener, focusAfterOpen, focusNextFrame } from './focus';
import { marked } from './Fragments';
import { Icon } from './Icon';
import { listingNames, type ListingTarget } from './ListingButton';
import { useBench } from './session';
import '../styles/listings.css';

type Binding={end:string;runtime:string;note:string};
const bindings:Record<Language,Binding>={
  python:{end:'py',runtime:'Python 3.10',note:'ctypes binds a Windows DLL. The declared argument and return types tell Python how to pass values and pointers.'},
  c:{end:'cpp',runtime:'MSVC · C++17',note:'Windows SDK headers declare the functions. Import libraries let the linker resolve those names.'},
  csharp:{end:'cs',runtime:'.NET 10',note:'Platform invocation connects managed code to a DLL. Each DllImport declaration specifies the native entry point or its library.'},
  powershell:{end:'ps1',runtime:'PowerShell 7',note:'Add-Type compiles the embedded C# declarations. The script calls the resulting static methods in the same session.'},
  rust:{end:'rs',runtime:'Rust 2024 · MSVC',note:'An extern block declares the Windows calling convention. Code inside unsafe must uphold every size, pointer and lifetime requirement.'},
};

function Languages({language,set}:{language:Language;set(next:Language):void}){
  return <fieldset className="listing-languages" aria-label="Complete example language">
    {labLanguages.map(l=><button key={l} type="button" aria-pressed={l===language}
      onClick={()=>set(l)}>{listingNames[l]}</button>)}
  </fieldset>;
}

function sections(blocks:string[]){
  let offset=0;
  return blocks.map(block=>{
    const lines=block.split('\n');
    const first=offset+1;
    offset+=lines.length;
    return {first,last:offset,lines:lines.map((text,i)=>({line:first+i,text}))};
  });
}

type ProgramProps={
  item:Listing;
  language:Language;
  call:string;
  part:number;
  excerpt:boolean;
  paired:boolean;
  jump:number;
  chosen:string;
  choose(language:string):void;
};

function SourcePane({item,language,call,part,excerpt,paired,jump,chosen,choose}:ProgramProps){
  const [wrap,changeWrap]=useState(true);
  const pre=useRef<HTMLElement>(null);
  const program=useRef<HTMLElement>(null);
  const groups=useMemo(()=>sections(item.code[language]),[item,language]);
  const binding=bindings[language];
  const implementation=item.topic==='io-buffers'
    ?'This program uses a local page calculation. The WDK macro itself is for driver code.'
    :item.topic==='native-severity'&&language!=='c'
    ?'This program implements the signed 32-bit success check in '+listingNames[language]+'.'
    :item.topic==='etw-payload'&&language!=='c'
    ?'A local helper fills the fields that the C++ header helper would prepare.'
    :binding.note;
  const current=groups[part];
  const name=listingNames[language];
  const content=useMemo(()=>groups.map((group,i)=>excerpt&&i!==part?null:
    <span key={group.first} data-active={i===part}>
      {group.lines.map(({text,line})=><span key={line} data-line={line}
        data-invocation={i>0&&text.includes(call+'(')||undefined}
      >{marked({text,marks:[]})}{'\n'}</span>)}
    </span>
  ),[groups,part,call,excerpt]);
  useLayoutEffect(()=>{
    const container=pre.current;
    if(!container)return;
    const target=jump>0&&container.querySelector<HTMLElement>('[data-active=true] [data-invocation]');
    const active=target||container.querySelector<HTMLElement>('[data-line="'+current?.first+'"]');
    if(active){
      const top=active.getBoundingClientRect().top-container.getBoundingClientRect().top;
      const inset=paired&&excerpt?8:12;
      container.scrollTop+=top-(target?Math.min(65,container.clientHeight/3):inset);
      if(!wrap)container.scrollLeft=0;
      choose('');
    }
  },[current,wrap,excerpt,paired,jump,choose]);

  function highlight(){
    const selection=window.getSelection();
    if(!program.current||!selection)return;
    const range=document.createRange();
    range.selectNodeContents(program.current);
    selection.removeAllRanges();
    selection.addRange(range);
    choose(selection.isCollapsed?'':language);
  }
  const pick=excerpt?'Select step':'Select all';
  return <section className="listing-code" aria-label={name+' program'} data-language={language}>
    <div className="listing-file">
      <div>
        <code>{item.topic}.{binding.end}</code>
        <small>{binding.runtime} · {excerpt?'Lines '+current?.first+'–'+current?.last:'Read only'}</small>
      </div>
      <button type="button" aria-pressed={wrap} aria-label={paired?'Wrap '+name:undefined}
        onClick={()=>changeWrap(!wrap)}>Wrap</button>
      <button type="button" onClick={highlight} aria-label={paired?pick+' · '+name:undefined}
        title={excerpt?'Select this step for copying':'Select the complete program for copying'}>
        <Icon name="copy" size={15}/>{pick}</button>
    </div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: keyboard scrolling is essential when reading long source files. */}
    <section className="listing-scroll" ref={pre} tabIndex={0} aria-label={name+' source for '+call} data-wrap={wrap}
      onPointerDown={()=>choose('')}>
      <pre><code ref={program}>{content}</code></pre>
    </section>
    <div className="listing-caption">
      <small role="status">{chosen===language?(excerpt?'Step':'Source')+' selected. Use Copy or Ctrl+C.':implementation}</small>
    </div>
  </section>;
}

function Reader({item,path,language,match,close,second,compare,swap}:{
  second:Language|undefined;compare(l:Language):void;swap():void;
  item:Listing;path:Atlas;language:Language;match:string|undefined;close():void}){
  const {state,dispatch}=useBench();
  const [part,select]=useState(match?item.steps.length-1:0);
  const [pending,ask]=useState('');
  const [full,showFull]=useState(false);
  const [jump,requestJump]=useState(0);
  const [chosen,choose]=useState('');
  const evidence=path.directory.catalog?.evidence;
  const recording=evidence?.checks[item.topic];
  const blocks=useMemo(()=>sections(item.code[language]),[item,language]);
  const paired=!!second;
  const excerpt=paired&&!full;
  const callStep=item.code[language].findIndex((block,index)=>index>0&&block.includes(path.call+'('));
  const panes={item,call:path.call,part,paired,excerpt,chosen,choose,jump};
  const example=path.records.languageExamples.find(ex=>ex.language===language);
  const step=item.steps[part],current=blocks[part];
  const id=path.workflow.id;
  const preview=pending?labPreset(path,state,pending,language):undefined;
  if(!step||!current)return null;
  function selectPart(i:number){
    requestJump(0);
    select(i);
  }
  function visit(as:'map'|'api'|'editor'){
    close();
    dispatch({type:'topic',id,selectedId:path.labAnchor,route:as==='api'?'api':'explore',
      pane:as==='editor'?'simulation':'architecture'});
    focusAfterOpen(as);
  }
  function load(label:string,replace=false){
    const target=labPreset(path,state,label,language);
    if(!target)return;
    if(target.conflict&&!replace){ask(label);return;}
    close();
    dispatch({type:'lab-preset',id,label,language,replace});
    focusAfterOpen('editor');
  }
  return <>
    <nav className="listing-steps" aria-label="Walk through this program">
      {item.steps.map((phase,i)=><button type="button" key={phase.title}
        aria-current={i===part?'step':undefined} onClick={()=>selectPart(i)}>
        <span>{i+1}</span>{phase.title}
      </button>)}
    </nav>
    {second&&<div className="listing-pair-controls">
      <label><span>{listingNames[language]} with</span>
        <select value={second} aria-label="Comparison language" onChange={event=>{
          const choice=labLanguages.find(l=>l===event.target.value);
          if(choice&&choice!==language)compare(choice);
        }}>
          {labLanguages.filter(l=>l!==language).map(l=><option key={l} value={l}>{listingNames[l]}</option>)}
        </select>
      </label>
      <button type="button" onClick={swap}><Icon name="swap" size={16}/>Swap languages</button>
      <button type="button" aria-pressed={full} onClick={()=>showFull(!full)}>
        <Icon name="code" size={16}/>Full programs
      </button>
      <small>Try opens the {listingNames[language]} simulator.</small>
    </div>}
    <div className="listing-workspace" data-compare={paired} data-excerpt={excerpt}>
      <div className="listing-narration">
        <div role="status">
          <small>Step {part+1} of {blocks.length} · {second?listingNames[language]+' + '+listingNames[second]:'Lines '+current.first+'–'+current.last}</small>
          <h3>{step.title}</h3>
          <p>{step.note}</p>
        </div>
        <div className="actions">
          {callStep>0&&<button type="button" onClick={()=>{select(callStep);requestJump(n=>n+1);}}
            title={'Find '+path.call+' in the program'}><Icon name="search" size={15}/>Find call</button>}
          <button type="button" aria-label="Previous step" aria-disabled={part===0}
            onClick={()=>{if(part>0)selectPart(part-1);}}><Icon name="back" size={16}/></button>
          <button type="button" onClick={()=>selectPart((part+1)%blocks.length)}>
            {part===blocks.length-1?'Start over':'Next step'}<Icon name={part===blocks.length-1?'reset':'next'} size={16}/></button>
        </div>
      </div>
      <SourcePane key={language} language={language} {...panes}/>
      {second&&<SourcePane key={second} language={second} {...panes}/>}
      <section className="listing-results">
        <h3><Icon name="terminal" size={18}/>Windows output</h3>
        <small>Recorded on x64 Windows build {evidence?.build}. No code runs in this reader.</small>
        <ol>
          {item.results.map(result=>{
            const label=result.preset;
            const target=label&&labPreset(path,state,label,language);
            return <li key={result.text} data-match={!!match&&label===match}>
              <div>
                {match&&match===label&&<small>Last simulated input</small>}
                {result.difference&&<small>Recorded</small>}
                <code>{result.text}</code>
              </div>
              {label&&target&&<button type="button" aria-haspopup={target.conflict?'dialog':undefined}
                aria-label={'Try '+label+' in the '+example?.title+' simulator'}
                onClick={dialogOpener(()=>load(label))}>Try {label}<Icon name="next" size={14}/></button>}
              {result.difference&&<div className="listing-difference" role="note">
                <strong>Simulator differs · <samp>{result.difference.model}</samp></strong>
                <span>{result.difference.why}</span>
              </div>}
            </li>;
          })}
        </ol>
        {item.results.some(r=>r.preset)?
          <small>Try loads the matching input in the simulator. Choose Simulate to compare the result.</small>:
          <button type="button" onClick={()=>visit('editor')}>Open related simulation<Icon name="next" size={15}/></button>}
      </section>
    </div>
    <div className="listing-contrast">
      <h3>What to compare</h3>
      <p>{item.caveat}</p>
      <div className="actions">
        <button type="button" onClick={()=>visit('api')}><Icon name="source" size={15}/>API reference</button>
        <button type="button" onClick={()=>visit('map')}><Icon name="diagram" size={15}/>Show on map</button>
      </div>
    </div>
    {evidence&&recording&&<details className="listing-proof">
      <summary>How this example was verified</summary>
      <p>All five programs printed the lines shown above on {evidence.platform} build {evidence.build}.
        The check compared standard output with line endings normalized and trailing whitespace removed.
        Results on another system can differ.</p>
      <div>{(second?[language,second]:[language]).map(key=>{
        const run=recording.runs[key];
        return <section key={key} aria-label={listingNames[key]+' verification'}>
          <h4>{listingNames[key]} · {item.topic}.{bindings[key].end}</h4>
          <span>{evidence.tools[key]}</span>
          <time dateTime={run.testedAt}>{run.testedAt.slice(0,19).replace('T',' ')} UTC</time>
          <small>SHA-256 of the full source</small>
          <code>{run.sha256}</code>
        </section>;
      })}</div>
      <small>Use UTF-8 with LF line endings and one final newline to compare the file with this hash.</small>
    </details>}
    <details className="listing-citations">
      <summary>Microsoft Learn references · {item.sources.length}</summary>
      <ul>{item.sources.map(key=>{
        const source=path.get('source.atlas.'+key);
        return source.kind==='source'&&<li key={key}>
          <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            <Icon name="source" size={16}/>{source.title}<span className="sr"> (new tab)</span></a>
        </li>;
      })}</ul>
    </details>
    {preview&&<PresetPrompt path={path} target={preview} cancel={()=>ask('')}
      keep={()=>visit('editor')} replace={()=>load(pending,true)}/>}
  </>;
}

export default function Listings({initial,close}:{initial:ListingTarget;close():void}){
  const {atlas,current}=useBench();
  const catalog=atlas.directory.catalog;
  const items=catalog?.listings??[];
  const [subject,filter]=useState('');
  const subjects=catalog?.contents.map(area=>{
    const topics=new Set(area.sections.flatMap(section=>section.topics));
    return {...area,topics,count:items.filter(row=>topics.has(row.topic)).length};
  }).filter(area=>area.count)??[];
  const [id,open]=useState(initial.id);
  const [query,search]=useState('');
  const [language,set]=useState(initial.language??atlas.example(current.exampleId).language);
  const [second,compare]=useState<Language>();
  function primary(next:Language){
    if(next===second)compare(language);
    set(next);
  }
  const area=useRef<HTMLDivElement>(null);
  const last=useRef('');
  const item=items.find(row=>'workflow.'+row.topic===id);
  const path=item&&id?atlasFor(atlas,id):undefined;
  const term=query.trim().toLowerCase();
  const rows=items.flatMap(entry=>{
    const slice=atlas.directory.slices.get('workflow.'+entry.topic);
    const area=subjects.find(s=>s.topics.has(entry.topic));
    if(!slice||(subject&&area?.id!==subject))return [];
    const haystack=[slice.call,slice.label,entry.title,entry.summary,area?.title].join(' ').toLowerCase();
    if(term&&!term.split(/\s+/).every(word=>haystack.includes(word)))return [];
    return [{entry,slice,area}];
  });
  function navigate(target?:string){
    last.current=id??'';
    open(target);
    focusNextFrame(()=>{
      const dialog=area.current?.closest('dialog');
      if(!dialog)return;
      dialog.scrollTop=0;
      if(area.current)area.current.scrollTop=0;
      const previous=Array.from(dialog.querySelectorAll<HTMLButtonElement>('[data-listing]'))
        .find(link=>link.dataset.listing===last.current);
      const heading=area.current?.querySelector<HTMLElement>('h3');
      (previous??heading)?.focus({preventScroll:true});
      if(previous)previous.scrollIntoView({block:'nearest'});
    });
  }
  return <div className="listing-reader" data-paired={!!path&&!!second} ref={area}>
    <div className="listing-tools">
      {path?<button type="button" onClick={()=>navigate()}><Icon name="back" size={15}/>All examples</button>:
        <input type="search" aria-label="Find a complete example" placeholder="Find by API or topic…" maxLength={100}
          value={query} onChange={e=>search(e.target.value)}/>}
      {path&&<button type="button" aria-pressed={!!second} className="pair-button"
        onClick={()=>compare(second?undefined:language==='c'?'python':'c')}>
        <Icon name="sequence" size={16}/>Compare languages
      </button>}
      <Languages language={language} set={primary}/>
    </div>
    {item&&path?<div className="listing-page">
      <ActivityLink to={{type:'example',id:item.topic,language}}/>
      <div className="listing-head">
        <h3 tabIndex={-1}><code>{path.call}</code> {item.title}</h3>
        <p>{item.summary}</p>
      </div>
      <Reader key={id} item={item} language={language} path={path} second={second}
        compare={compare} swap={()=>{if(second)primary(second);}} match={id===initial.id?initial.result:undefined} close={close}/>
    </div>:<>
      <h3 tabIndex={-1}>Follow a Windows call from setup to result</h3>
      <p>Read complete programs tested on x64 Windows, then compare their output with the simulator. The programs stay as text in this reader.</p>
      <div className="listing-filter">
        <label>Subject
          <select value={subject} onChange={e=>filter(e.target.value)}>
            <option value="">All subjects</option>
            {subjects.map(area=><option key={area.id} value={area.id}>{area.title} ({area.count})</option>)}
          </select>
        </label>
        <small role="status">{rows.length} of {items.length} examples · {listingNames[language]}</small>
        {(term||subject)&&<button type="button" onClick={()=>{search('');filter('');}}>Clear search</button>}
      </div>
      {!rows.length&&<p>No match. Try a shorter name or choose another subject.</p>}
      <div className="listing-directory">{rows.map(({entry,slice,area})=>
        <button key={slice.id} type="button" data-listing={slice.id} onClick={()=>navigate(slice.id)}>
          <span>
            <small>{area?.title}</small>
            <code>{slice.call}</code><b>{entry.title}</b>
            <small>{entry.steps.length} steps · {sections(entry.code[language]).at(-1)?.last} lines · {slice.label}</small>
          </span>
          <Icon name="next" size={16}/>
        </button>)}</div>
    </>}
  </div>;
}
