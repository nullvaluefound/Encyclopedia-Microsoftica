import { useContext, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RequirementPath } from './FileButton';
import { fileLinks, isBuildFile, type FileFocus, type FileTarget, examplesFor, fileEntries, fileKinds, fileNeighbors, findFiles, type FileEntry, type FileExample } from '../../domain/system-files.ts';
import type { SystemFile } from '../../domain/content/catalog-schema.ts';
import { usePages } from './CoursePages';
import { focusAfterOpen, focusNextFrame, initialDialogFocus } from './focus';
import { Icon, type Glyph } from './Icon';
import { Programs } from './ProgramButton';
import { useBench } from './session';
import '../styles/system-files.css';

const glyph:Record<SystemFile['kind'],Glyph>={
  program:'terminal',startup:'pc',library:'blocks',driver:'chip',assembly:'cube',contract:'graph',console:'settings',data:'storage',image:'drive',
  header:'code',include:'book',link:'blocks',
};

function LearnLink({id,short=false}:{id:string;short?:boolean}){
  const {atlas}=useBench();
  const ref=atlas.get('source.atlas.'+id);
  if(ref.kind!=='source')return null;
  return <a href={ref.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer"
    title={ref.title+' · Microsoft Learn'} aria-label={ref.title+' on Microsoft Learn (opens in a new tab)'}>
    <Icon name="source" size={15}/>{short?'Source':ref.title}
  </a>;
}

type Visit=FileTarget&{filter?:string;kind?:string;offset?:number;row?:string};
type Traverse=(name:string,focus?:FileFocus,from?:Partial<Visit>)=>void;

function Examples({entry,initial,visit,traverse,close}:{
  entry:FileEntry;initial:string;visit:Visit;traverse:Traverse;close():void;
}){
  const {atlas,dispatch}=useBench();
  const launch=useContext(Programs);
  const [kind,change]=useState(visit.kind??'');
  const [filter,search]=useState(visit.filter??initial);
  const focus=visit.focus;
  const priority=(row:FileExample)=>row.topic===focus?.topic&&row.op===focus.op?2:Number(row.topic===atlas.workflow.id);
  const all=[...entry.examples].sort((a,b)=>priority(b)-priority(a));
  const list=examplesFor(all,filter,kind);
  const {summary,page,top,bottom,start}=usePages(list,10,'examples',JSON.stringify([filter,kind]),
    filter===visit.filter&&kind===visit.kind?visit.offset:0);
  function path(row:FileExample){
    const {build,cited}=fileLinks(atlas.directory,row.topic,undefined,row.op);
    const files=[...build,...cited];
    if(files.length<2)return null;
    const rowKey=row.topic+'.'+(row.op??'');
    return <RequirementPath current={entry.file.name} label={'Files for '+row.name} files={files}
      focus={{topic:row.topic,call:row.name,...(row.op?{op:row.op}:{})}}
      open={(name,target)=>traverse(name,target,{filter,kind,offset:start,row:rowKey})}/>;
  }
  function open(row:FileExample,edit=false){
    if(row.op){launch?.(row.topic.slice('workflow.'.length),row.op);return;}
    const slice=atlas.directory.slices.get(row.topic);
    if(!slice)return;
    close();
    dispatch({type:'topic',id:row.topic,selectedId:slice.anchor,
      route:edit?'explore':'api',pane:edit?'simulation':'architecture'});
    focusAfterOpen(edit?'editor':'api');
  }
  return <section className="module-examples" aria-label="Related examples">
    <h4>Calls and examples</h4>
    <small>The linked references list this name. Versions, targets and frameworks can differ. Labs simulate the calls.</small>
    {all.length>5&&<div className="module-filters">
      <input type="search" aria-label="Filter file examples" placeholder="Find a call or topic…" value={filter}
        onChange={event=>search(event.target.value)} maxLength={100}/>
      <select aria-label="Example type" value={kind} onChange={event=>change(event.target.value)}>
        <option value="">All examples</option>
        {all.some(row=>!row.op)&&<option value="api">API reference</option>}
        {all.some(row=>row.op)&&<option value="program">Multi-call lab</option>}
      </select>
    </div>}
    <div className="bar">
      <small role="status">{list.length?summary+' '+(list.length===1?'example':'examples'):'No matching examples'}</small>
      {(filter||kind)&&<button type="button" className="text-link" onClick={()=>{search('');change('');}}>Clear filters</button>}
      {top}
    </div>
    <ol start={start+1} aria-label="File examples" className="index-results">
      {page.map(row=><li data-call={row.name} data-topic={row.topic} data-operation={row.op}
        key={row.topic+'.'+(row.op??'')} className="module-call" data-key={row.topic+'.'+(row.op??'')}
        data-origin={priority(row)===2||undefined}>
        <button type="button" onClick={()=>open(row)} className="open-call">
          <Icon name={row.op?'lab':'book'} size={17}/>
          <span><small>{row.op?'Multi-call lab':'API'} · {row.label}{priority(row)===2?' · selected call':row.topic===atlas.workflow.id?' · current':''}</small>
            <b>{row.name}</b>{row.purpose&&<small>{row.purpose}</small>}</span>
        </button>
        <div className="actions">
          {!row.op&&<button type="button" className="text-link" onClick={()=>open(row,true)}>
            <Icon name="code" size={15}/>Code</button>}
          <LearnLink id={row.source} short/>
        </div>
        {path(row)}
      </li>)}
    </ol>
    {bottom}
  </section>;
}

function RelatedFiles({file,open,close,collapsible}:{file:SystemFile;open(name:string):void;close():void;collapsible:boolean}){
  const {atlas,dispatch}=useBench();
  const {same,linked}=useMemo(()=>fileNeighbors(atlas.directory,file),[atlas.directory,file]);
  const [limit,more]=useState(4);
  function inspect(topic:string,id:string){
    close();
    dispatch({type:'topic',id:topic,selectedId:id,pane:'context',tab:'Overview'});
    focusAfterOpen('context');
  }
  if(!same.length&&!linked.length)return null;
  return <>
    {same.length>0&&<div className="module-links"><small>Same map component</small>
      {same.map(row=><button type="button" className="text-link" key={row.name} onClick={()=>open(row.name)}>{row.name}</button>)}
    </div>}
    {linked.length>0&&<details className="linked-files" open={!collapsible}>
      <summary>Files on connected components · {linked.reduce((n,link)=>n+link.group.length,0)}</summary>
      <p>Arrows show the original map relationships. These files illustrate the components at either end.</p>
      <ul>{linked.slice(0,limit).map(({topic,title,edge,from,to,group})=><li key={edge.id}>
        <button type="button" className="file-edge" data-link={edge.id} onClick={()=>inspect(topic,edge.id)}>
          <span><small>{title} · {edge.label}</small>
            <span data-layer={from.layer}>{from.shortTitle}</span> → <span data-layer={to.layer}>{to.shortTitle}</span>
          </span>
          <Icon name="next" size={16}/>
        </button>
        <div className="module-links">
          {group.map(row=><button type="button" className="text-link" key={row.name}
            onClick={()=>open(row.name)}><Icon name={glyph[row.kind]} size={15}/>{row.name}</button>)}
        </div>
      </li>)}</ul>
      {linked.length>limit&&<button type="button" className="text-link" onClick={()=>more(limit+4)}>
        More connections · {linked.length-limit} left
      </button>}
    </details>}
  </>;
}

function Details({entry,visit,query,back,open,previous,returnToPrevious,close}:{
  entry:FileEntry;query:string;previous:string|undefined;
  visit:Visit;back():void;open:Traverse;returnToPrevious():void;close():void;
}){
  const {atlas,dispatch}=useBench();
  const {file,examples}=entry;
  const start=examplesFor(examples,query,'');
  const node=atlas.node('component.'+file.component);
  function navigate(as:'map'|'component'|'article'){
    close();
    dispatch({type:'topic',id:'workflow.'+file.topic,selectedId:node.id,pane:'architecture',route:as==='map'?'explore':as});
    focusAfterOpen(as);
  }
  return <section className="module-detail" aria-label="Windows file details" data-layer={node.layer}>
    <div className="bar">
      <button type="button" className="text-link" onClick={back}><Icon name="back" size={16}/>File list</button>
      {previous&&<button type="button" className="text-link" onClick={returnToPrevious}><Icon name="returning" size={16}/>Back to {previous}</button>}
      <small>{fileKinds[file.kind]} · {entry.label}</small>
    </div>
    <div className="module-overview">
      <div className="module-titles"><Icon name={glyph[file.kind]} size={25}/><h3 tabIndex={-1}>{file.name}</h3></div>
      <p>{file.summary}</p>
      {isBuildFile(file)&&<small>{file.kind==='link'?'The linker can use this file when building a program or driver.':
        file.kind==='include'?'The reference names this header to include. The declaration can be in another file.':
          'The reference locates the declaration here. Check which header to include for your target.'}</small>}
      <div className="actions">
        <button type="button" onClick={()=>navigate('map')} className="primary"><Icon name="diagram" size={17}/>Map · {entry.title}</button>
        <button type="button" onClick={()=>navigate('component')}><Icon name="blocks" size={16}/>Entry</button>
        <button type="button" onClick={()=>navigate('article')}><Icon name="book" size={16}/>Article</button>
      </div>
    </div>
    <details open={!examples.length} className="module-sources">
      <summary>Microsoft Learn · {file.sources.length}</summary>
      {file.sources.map(id=><LearnLink id={id} key={id}/>)}
    </details>
    <RelatedFiles file={file} open={open} close={close} collapsible={!!examples.length}/>
    {!!examples.length&&<Examples entry={entry} visit={visit} traverse={open} initial={examples.length>5&&start.length&&!visit.focus?query:''} close={close}/>}
  </section>;
}

export default function SystemFiles({initial,close}:{initial:FileTarget|undefined;close():void}){
  const {atlas}=useBench();
  const entries=useMemo(()=>fileEntries(atlas.directory),[atlas.directory]);
  const [trail,remember]=useState<Visit[]>(initial?[initial]:[]);
  const selected=trail.at(-1);
  const origin=useRef(initial?.name);
  const [query,search]=useState('');
  const [kind,choose]=useState('');
  const results=findFiles(entries,query,kind);
  const {summary,page,start,top,bottom}=usePages(results,12,'files',JSON.stringify([kind,query]),
    results.findIndex(row=>row.file.name===initial?.name));
  const current=entries.find(entry=>entry.file.name===selected?.name);
  const root=useRef<HTMLDivElement>(null);
  // The index can replace a lab inside the same open dialog. Clear the
  // prior scroll position, including after a lazy load on a small screen.
  useLayoutEffect(()=>{
    if(!initial)return;
    return initialDialogFocus(root.current,()=>{
      root.current?.closest('dialog')?.scrollTo({top:0});
      root.current?.querySelector('h3')?.focus({preventScroll:true});
    });
  },[initial]);
  function open(name:string,focus?:FileFocus,from?:Partial<Visit>){
    remember(items=>[
      ...items.slice(-16).map((item,i,all)=>from&&i===all.length-1?{...item,...from}:item),{name,focus},
    ]);
    focusEntry();
  }
  function previous(){
    remember(items=>items.slice(0,-1));
    focusEntry(trail.at(-2)?.row);
  }
  function focusEntry(row?:string){
    focusNextFrame(()=>{
      if(row){
        const items=root.current?.querySelectorAll<HTMLElement>('.module-call');
        const path=Array.from(items??[]).find(item=>item.dataset.key===row)?.querySelector('details');
        if(path){
          path.open=true;
          path.querySelector('summary')?.focus({preventScroll:true});
          path.scrollIntoView({block:'center'});
          return;
        }
      }
      root.current?.querySelector('h3')?.focus({preventScroll:true});
      root.current?.closest('dialog')?.scrollTo({top:0});
    });
  }
  function back(){
    remember([]);
    focusNextFrame(()=>{
      const index=page.findIndex(entry=>entry.file.name===origin.current);
      const target=root.current?.querySelectorAll<HTMLButtonElement>('.module-open')[index];
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'center'});
    });
  }
  return <div className="reference file-index" ref={root}>
    {current&&selected?<Details entry={current} visit={selected} key={current.file.name} query={query} back={back} open={open} previous={trail.at(-2)?.name} returnToPrevious={previous} close={close}/>:<>
      <p>Connect a Windows name to its role, map and examples. Explore runtime files, API sets and C/C++ build requirements. A name alone cannot identify a file on your device.</p>
      <div className="module-filters">
        <input type="search" aria-label="Find a Windows file" placeholder="File name, API or component…" maxLength={320}
          value={query} onChange={e=>search(e.target.value)}/>
        <select aria-label="File type" value={kind} onChange={e=>choose(e.target.value)}>
          <option value="">All types</option>
          {Object.entries(fileKinds).map(([id,title])=><option key={id} value={id}>{title}</option>)}
        </select>
      </div>
      <div className="bar">
        <small role="status">{results.length?summary+' '+(results.length===1?'name':'names'):'No matching files'}</small>
        {(query||kind)&&<button type="button" className="text-link" onClick={()=>{search('');choose('');}}>Clear filters</button>}
        {top}
      </div>
      <ol aria-label="Windows files" className="index-results" start={start+1}>
        {page.map(({file,examples,title})=><li key={file.name} data-file={file.name} data-layer={atlas.node('component.'+file.component).layer}>
          <button type="button" className="module-open" onClick={()=>{origin.current=file.name;open(file.name);}}>
            <Icon name={glyph[file.kind]} size={21}/>
            <span><b>{file.name}</b><small>{fileKinds[file.kind]} · {title}</small></span>
            {!!examples.length&&<small>{examples.length} {examples.length===1?'example':'examples'}</small>}
            <Icon name="next" size={16}/>
          </button>
        </li>)}
      </ol>
      {bottom}
    </>}
  </div>;
}
