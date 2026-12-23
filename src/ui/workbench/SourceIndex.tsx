import { ListingBrowser } from './ListingButton';
import { useContext, useMemo, useRef, useState } from 'react';
import { findSources, sourceRank, roles, sourcePages, useNames, type SourceFilters, type SourcePage,
  type SourceUse } from '../../domain/source-index.ts';
import { usePages } from './CoursePages';
import { focusAfterOpen, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { Programs } from './ProgramButton';
import { FileBrowser } from './FileButton';
import { useBench } from './session';
import '../styles/source-index.css';

const empty:SourceFilters={query:'',role:'',scope:'',kind:''};
const plural=(n:number)=>(n===1?'1 topic':n+' topics');

function SourceUses({page,filters,close,back}:{page:SourcePage;filters:SourceFilters;close():void;back():void}){
  const {atlas,dispatch}=useBench();
  const listing=useContext(ListingBrowser);
  const launch=useContext(Programs);
  const files=useContext(FileBrowser);
  const [target,choose]=useState('');
  const [only,show]=useState(filters.kind);
  const rank=sourceRank(filters);
  const options=[...page.topics].sort((a,b)=>
    rank(b)-rank(a)||Number(b.id===atlas.workflow.id)-Number(a.id===atlas.workflow.id));
  const topic=options.find(row=>row.id===target)??options[0];
  const head=page.citations[0];
  if(!topic||!head)return null;
  const uses=topic.uses.filter(use=>!only||use.kind===only);
  function inspect(use:SourceUse){
    if(!topic)return;
    if(use.kind==='listing'){listing?.({id:topic.id});return;}
    if(use.kind==='file'){files?.(use.label,use.fileFocus);return;}
    if(use.op){
      launch?.(topic.id.slice('workflow.'.length),use.op);
      return;
    }
    close();
    dispatch({type:'topic',id:topic.id,selectedId:use.id,pane:'context',tab:'Sources'});
    focusAfterOpen('context');
  }
  return <section className="source-detail" aria-label="Source details">
    <div className="bar">
      <button type="button" className="text-link" onClick={back}><Icon name="back" size={16}/>Source list</button>
      <small>{head.publisher} · {plural(page.topics.length)}</small>
    </div>
    <h3 tabIndex={-1}>{head.title}</h3>
    <a href={page.url} rel="noopener noreferrer" referrerPolicy="no-referrer" target="_blank">
      Open on Microsoft Learn <Icon name="source" size={15}/>
    </a>
    <div className="source-options">
      <label>Topic citing this page
        <select value={topic.id} onChange={e=>{choose(e.target.value);show('');}}>
          {options.map(row=><option key={row.id} value={row.id}>{row.label}{row.id===atlas.workflow.id?' · current':''}</option>)}
        </select>
      </label>
      <label>Show uses
        <select value={only} onChange={e=>show(e.target.value)}>
          <option value="">All ({topic.uses.length})</option>
          {Array.from(new Set(topic.uses.map(use=>use.kind))).map(kind=>
            <option key={kind} value={kind}>{useNames[kind]} ({topic.uses.filter(x=>x.kind===kind).length})</option>)}
        </select>
      </label>
    </div>
    {topic.citations.map(ref=><div className="source-locator" key={ref.id}>
      <div className="bar">
        <small>{roles[ref.evidenceRole]} · {ref.reviewState.replaceAll('-',' ')}</small>
        <small>{ref.reviewState==='source-linked'?'Reference checked':'Reviewed'} {ref.reviewedAt}</small>
      </div>
      <p>{ref.locator}</p>
      {ref.updatedAt&&<small>Page updated {ref.updatedAt}</small>}
      {ref.reviewState==='qualified-stale'&&<p className="warning">This source needs another review.</p>}
      <details>
        <summary>Scope and attribution</summary>
        <p>{ref.applicability.windowsFamilies.join(', ')} · {ref.applicability.scenario}</p>
        <p>{ref.license.name} · {ref.license.mode} · Accessed {ref.accessedAt}</p>
        <small>{ref.license.usageNote} {ref.usageNote}</small>
      </details>
    </div>)}
    <div className="bar">
      <h4>Used in {topic.label}</h4>
      <small role="status">{uses.length} {uses.length===1?'use':'uses'} · {topic.group}</small>
    </div>
    <ol className="index-results" aria-label="Citations in this topic">
      {uses.map(use=><li className="reference-entry" key={use.id} data-use={use.id}>
        <button type="button" className="open-entry" onClick={()=>inspect(use)}>
          <span><small>{useNames[use.kind]} · {use.kind==='listing'?'Read program':use.kind==='file'?use.fileFocus?'Files for '+use.fileFocus.call:'Open file entry':use.op?'Open the lab':'Inspect evidence'}</small>
            <b>{use.label}</b>{use.detail}</span>
          <Icon name={use.op?'code':'next'} size={17}/>
        </button>
      </li>)}
    </ol>
    {uses.length>3&&<button type="button" className="text-link" onClick={back}><Icon name="back" size={16}/>Back to source list</button>}
  </section>;
}

export default function SourceIndex({initial,close}:{initial:string|undefined;close():void}){
  const {atlas}=useBench();
  const {directory}=atlas;
  const pages=useMemo(()=>sourcePages(directory),[directory]);
  const [selected,select]=useState(initial);
  const [filters,set]=useState(empty);
  const {query,scope,kind,role}=filters;
  const rank=sourceRank(filters);
  const matches=useMemo(()=>findSources(pages,filters),[pages,filters]);
  const {summary,page,start,top,bottom}=usePages(matches,12,'source pages',JSON.stringify(filters),
    matches.findIndex(row=>row.url===initial));
  const ref=useRef<HTMLDivElement>(null);
  const current=pages.find(row=>row.url===selected);
  const back=()=>{
    select(undefined);
    focusNextFrame(()=>{
      const index=page.findIndex(row=>row.url===selected);
      const item=ref.current?.querySelectorAll<HTMLButtonElement>('.open-entry')[index];
      item?.focus({preventScroll:true});
      item?.scrollIntoView({block:'center'});
    });
  };
  const open=(url:string)=>{
    select(url);
    focusNextFrame(()=>{
      ref.current?.querySelector('h3')?.focus({preventScroll:true});
      ref.current?.scrollIntoView({block:'start'});
    });
  };
  return <div className="reference source-index" ref={ref}>
    {current?<SourceUses page={current} filters={filters} close={close} back={back}/>:<>
      <p>Find a Microsoft Learn page and see where the encyclopedia cites it. You can inspect the citations offline.</p>
      <input type="search" aria-label="Find a source" placeholder="Title, file, API, topic, date or URL…" maxLength={300}
        value={query} onChange={e=>set({...filters,query:e.target.value})}/>
      <div className="source-options">
        <select aria-label="Evidence type" value={role} onChange={e=>set({...filters,role:e.target.value})}>
          <option value="">All evidence</option>
          {Object.entries(roles).filter(([id])=>pages.some(row=>row.citations.some(item=>item.evidenceRole===id)))
            .map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <select aria-label="Cited by" value={kind} onChange={e=>set({...filters,kind:e.target.value})}>
          <option value="">All uses</option>
          {Object.entries(useNames).map(([id,label])=><option key={id} value={id}>{label}</option>)}
        </select>
        <button type="button" aria-pressed={!!scope} onClick={()=>set({...filters,scope:scope?'':atlas.workflow.id})}>Current topic</button>
      </div>
      <div className="bar">
        <small role="status">{matches.length?summary+' source '+(matches.length===1?'page':'pages'):'No matching sources'}{scope?' · '+atlas.label:''}</small>
        {(query||kind||scope||role)&&<button type="button" className="text-link" onClick={()=>set(empty)}>Clear filters</button>}
        {top}
      </div>
      <ol className="index-results" aria-label="Source pages" start={start+1}>
        {page.map(row=>{
          const item=[...row.topics].sort((a,b)=>rank(b)-rank(a))[0]?.citations[0]??row.citations[0];
          return item&&<li className="reference-entry" key={row.url} data-source={item.id}>
            <button type="button" className="open-entry" onClick={()=>open(row.url)}>
              <span><small>{roles[item.evidenceRole]} · {plural(row.topics.length)} · {item.reviewState==='source-linked'?'Checked':'Reviewed'} {item.reviewedAt}</small>
                <b>{item.title}</b>{item.locator}</span><Icon name="next" size={18}/>
            </button>
          </li>;
        })}
      </ol>
      {bottom}
    </>}
  </div>;
}
