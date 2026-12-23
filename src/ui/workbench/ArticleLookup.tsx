import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { articleLookup, lookupLimit, type LookupHit, type LookupKind } from '../../domain/article-lookup.ts';
import { Dialog } from './Controls';
import { Icon, type Glyph } from './Icon';
import { focusAfterOpen, focusNextFrame, initialDialogFocus } from './focus';
import { useBench } from './session';
import '../styles/article-lookup.css';

const names:Record<LookupKind,[string,Glyph]>={
  Term:['Terms','book'],Component:['Components','blocks'],Call:['Calls','code'],
  Parameter:['Parameters','list'],Passage:['Passages','stories'],
};
const perPage=5;

function tag({kind,helper}:LookupHit['item']){
  if(kind==='Call')return helper?'Teaching helper':'API';
  return kind;
}

// Accept one visible piece of published text. Ignore cross-paragraph ranges,
// form fields, annotations, code editors and the output of the simulator.
function selectedWords(article:HTMLElement){
  const selection=window.getSelection();
  if(!selection||selection.isCollapsed||selection.rangeCount!==1)return '';
  const range=selection.getRangeAt(0);
  const container=range.commonAncestorContainer;
  const subject=container instanceof Element?container:container.parentElement;
  const prose=subject?.closest('.reading-intro > p, #reading-title, .read-caption > p, .reading-path li > p, .reading-section > p, .reading-limit > p, .reading-guide dd, .reading-terms dd, .reading-section h3');
  if(!prose||!article.contains(prose)||!prose.getClientRects().length||
    prose.closest('[contenteditable], .artifact')||prose.querySelector('input,textarea,button,[contenteditable]'))return '';
  const words=range.toString().trim().replace(/\s+/g,' ');
  return words.length<=lookupLimit?words:'';
}

type Move={topic:string;item:string};
type Actions={
  close():void;
  jumpTo(key:string):void;
  openTerm(move:Move):void;
};

function Highlight({value,query}:{value:string;query:string}){
  const needle=query.trim();
  const start=value.toLowerCase().indexOf(needle.toLowerCase());
  if(!needle||start<0)return <>{value}</>;
  return <>{value.slice(0,start)}<mark>{value.slice(start,start+needle.length)}</mark>{value.slice(start+needle.length)}</>;
}

function Definition({hit,query,actions}:{hit:LookupHit;query:string;actions:Actions}){
  const {atlas,dispatch}=useBench();
  const {item,topic,local,excerpt}=hit;
  const slice=atlas.directory.slices.get(topic);
  if(!slice)return null;
  const node=atlas.node(item.component);
  const api=item.part!==undefined;
  const passage=item.kind==='Passage';
  const evidence=excerpt?.evidence??item.evidence;
  const {sourceIds,confidence,applicability}=evidence;
  const go=(target:'map'|'api'|'article')=>{
    actions.close();
    if(target==='article'){
      if(item.kind==='Term'){
        actions.openTerm({topic,item:item.key});
        return;
      }
      if(!local)dispatch({type:'topic',id:topic,route:'article',pane:'architecture'});
      const key=excerpt?.section??'title';
      focusNextFrame(()=>actions.jumpTo(key));
      return;
    }
    if(target==='api'){
      dispatch({type:'topic',id:topic,route:'api',selectedId:item.component,pane:'architecture',apiPart:item.part??0});
    }else dispatch({type:'topic',id:topic,route:'explore',selectedId:item.component,pane:'architecture'});
    focusAfterOpen(target);
  };
  return <section className="lookup-card" data-layer={node.layer} aria-labelledby="lookup-word">
    <div className="lookup-at"><Icon name={names[item.kind][1]} size={16}/>
      <span>{tag(item)} · {local?'This article':slice.label}</span></div>
    <h3 id="lookup-word" tabIndex={-1}><Highlight value={item.title} query={query}/></h3>
    {api&&<strong>{item.hint}</strong>}
    {item.helper&&<small className="lookup-fiction">Fictional teaching function for this simulation.</small>}
    {passage&&<small>{excerpt?.label??'Short answer'} · {slice.label}</small>}
    <p><Highlight value={excerpt?.text??item.detail} query={query}/></p>
    {!passage&&<small className="lookup-node">
      <Icon name="cube" size={16}/>{item.kind==='Component'?item.hint:node.title}
    </small>}
    <div className="actions">
      {api&&<button type="button" onClick={()=>go('api')}><Icon name="code" size={16}/>Call reference</button>}
      {item.kind==='Term'&&<button type="button" onClick={()=>go('article')}><Icon name="book" size={16}/>Read in context</button>}
      {passage&&<button type="button" onClick={()=>go('article')}>
        <Icon name="book" size={16}/>{!excerpt?'Open article':'Read '+excerpt.label.toLowerCase()}
      </button>}
      {!passage&&<button type="button" onClick={()=>go('map')}><Icon name="diagram" size={16}/>Show on map</button>}
    </div>
    <details>
      <summary>Sources ({sourceIds.length})</summary>
      <div className="lookup-proof">
        <strong>{evidence.epistemicLabel} · {evidence.reviewState}</strong>
        <small>{applicability.scenario}</small>
        <small>Confidence · {confidence.level} · {confidence.rationale}</small>
        {evidence.reviewState==='source-linked'&&<small>Independent review pending.</small>}
      </div>
      <small>Source links open online in a new tab.</small>
      <ul>{sourceIds.map(id=>{
        const source=atlas.get(id);
        return source.kind==='source'&&<li key={id}>
          <a href={source.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
            {source.title}<Icon name="source" size={14}/>
          </a>
          <small>{source.locator}</small>
          <small>{source.publisher} · {source.reviewState} · {source.reviewedAt}</small>
        </li>;
      })}</ul>
    </details>
  </section>;
}

function PocketIndex({initial,actions}:{initial:string;actions:Actions}){
  const {atlas}=useBench();
  const input=useRef<HTMLInputElement>(null);
  const [query,change]=useState(initial);
  const [kind,filter]=useState<LookupKind|'All'>('All');
  const [here,setHere]=useState(false);
  const [selected,pick]=useState(0);
  const hits=useMemo(()=>articleLookup(atlas,query,kind,here),[atlas,query,kind,here]);
  const offset=Math.floor(selected/perPage)*perPage;
  const hit=hits[selected];
  const page=hits.slice(offset,offset+perPage);
  useLayoutEffect(()=>initialDialogFocus(input.current,()=>{
    input.current?.focus({preventScroll:true});
    input.current?.select();
  }),[]);
  const choose=(index:number)=>{
    pick(index);
    focusNextFrame(()=>{
      const heading=document.getElementById('lookup-word');
      heading?.focus({preventScroll:true});
      heading?.scrollIntoView({block:'nearest'});
    });
  };
  function clear(){
    pick(0);filter('All');setHere(false);change('');
    input.current?.focus();
  }
  return <div className="article-lookup">
    <div className="lookup-tools">
      <div>
        <Icon name="search" size={17}/>
        <input type="search" aria-label="Look up a word or phrase" placeholder="Term, API or phrase"
          autoComplete="off" spellCheck={false} maxLength={lookupLimit} ref={input} value={query}
          onKeyDown={e=>{
            if(e.nativeEvent.isComposing||e.altKey||e.shiftKey||e.ctrlKey||e.metaKey)return;
            if(e.key==='Escape'){e.preventDefault();e.stopPropagation();actions.close();return;}
            if(!hit)return;
            if(e.key==='Enter'){e.preventDefault();choose(selected);}
            if(e.key==='ArrowDown'||e.key==='ArrowUp'){
              e.preventDefault();
              pick(Math.max(0,Math.min(hits.length-1,selected+(e.key==='ArrowUp'?-1:1))));
            }
          }} onChange={e=>{change(e.target.value);pick(0);}}/>
      </div>
      <select aria-label="Kinds of entries" value={kind} onChange={e=>{filter(e.target.value as LookupKind|'All');pick(0);}}>
        <option value="All">All entries</option>
        {Object.entries(names).map(([id,[label]])=><option key={id} value={id}>{label}</option>)}
      </select>
      <button type="button" className="text-link" onClick={clear}>Reset</button>
    </div>
    <div className="lookup-count">
      {query.trim()?<button type="button" aria-pressed={here} onClick={()=>{setHere(!here);pick(0);}}>This article only</button>:
        <small>In this article</small>}
      <small role="status" aria-atomic="true">{hit?(selected+1)+' of '+hits.length:'No matches'}
        {hit&&<span className="sr">{' · '+hit.item.title+' · '+tag(hit.item)}</span>}</small>
      <div>
        <button type="button" aria-label="Previous match" disabled={!selected} onClick={()=>pick(selected-1)}><Icon name="back"/></button>
        <button type="button" aria-label="Next match" disabled={selected>=hits.length-1} onClick={()=>pick(selected+1)}><Icon name="next"/></button>
      </div>
    </div>
    {hit?<div className="lookup-grid">
      <Definition key={hit.item.key} hit={hit} query={query} actions={actions}/>
      <div className="lookup-entries">
        <ol aria-label="Lookup results" start={offset+1}>
          {page.map(({item,topic,local},i)=><li key={item.key}>
            <button type="button" aria-pressed={selected===offset+i} onClick={()=>choose(offset+i)}>
              <Icon name={names[item.kind][1]} size={16}/>
              <span><strong>{item.title}</strong>
                <small>{tag(item)} · {local?'This article':atlas.directory.slices.get(topic)?.label}</small></span>
            </button>
          </li>)}
        </ol>
        {hits.length>perPage&&<div className="bar">
          <button type="button" aria-label="Previous page of matches" disabled={!offset} onClick={()=>pick(offset-perPage)}><Icon name="back"/></button>
          <small>{offset+1}–{offset+page.length} of {hits.length}</small>
          <button type="button" aria-label="Next page of matches" disabled={offset+page.length>=hits.length} onClick={()=>pick(offset+perPage)}><Icon name="next"/></button>
        </div>}
      </div>
    </div>:<p>Try a shorter phrase, choose All entries or reset to browse this article.</p>}
    <small className="lookup-hint">Select words in the article and press F2 to look them up. Use ↑ or ↓ here to compare matches and Enter to read. Escape returns to your place.</small>
  </div>;
}

export function ArticleLookup({jumpTo,reachTerm}:{jumpTo(key:string):void;reachTerm(id:string):void}){
  const {dispatch}=useBench();
  const control=useRef<HTMLButtonElement>(null);
  const pending=useRef('');
  const [initial,show]=useState<string|null>(null);
  const host=initial===null?null:document.getElementById('top');
  useLayoutEffect(()=>{
    const button=control.current;
    const article=button?.closest('article');
    if(!article||!button)return;
    const hotkey=(event:KeyboardEvent)=>{
      if(event.key!=='F2'||event.defaultPrevented||event.ctrlKey||event.altKey||event.metaKey||
        event.shiftKey||event.isComposing||event.repeat||!button.getClientRects().length||
        document.querySelector('dialog[open]'))return;
      if(event.composedPath().some(target=>target instanceof HTMLElement&&
        (target.isContentEditable||target.matches('textarea,input,select,[aria-keyshortcuts="F2"]:not(.lookup-launch)'))))return;
      const active=document.activeElement;
      const term=active?.closest<HTMLButtonElement>('button[data-term]');
      const query=term&&article.contains(term)?term.textContent?.trim()??'':selectedWords(article);
      if(!article.contains(active)&&(active!==document.body||!query))return;
      event.preventDefault();
      if(!article.contains(active)||active===article)button.focus({preventScroll:true});
      dispatch({type:'pause'});
      show(query);
    };
    document.addEventListener('keydown',hotkey);
    return ()=>document.removeEventListener('keydown',hotkey);
  },[dispatch]);
  const actions:Actions={
    close:()=>show(null),
    jumpTo,
    openTerm({topic,item}){
      dispatch({type:'topic',id:topic,selectedId:item,route:'article',pane:'architecture'});
      focusNextFrame(()=>reachTerm(item));
    },
  };
  return <>
    <button type="button" className="text-link lookup-launch" ref={control} aria-label="Look up in article"
      title="Look up selected words or search the atlas (F2)" aria-keyshortcuts="F2" aria-haspopup="dialog"
      onPointerDown={event=>{
        const article=event.currentTarget.closest('article');
        pending.current=article?selectedWords(article):'';
      }} onPointerCancel={()=>{pending.current='';}} onClick={event=>{
        const article=event.currentTarget.closest('article');
        const query=(event.detail&&pending.current)||(article?selectedWords(article):'');
        pending.current='';
        event.currentTarget.focus({preventScroll:true});
        dispatch({type:'pause'});
        show(query);
      }}>
      <Icon name="search" size={16}/><span>Look up</span>
    </button>
    {host&&initial!==null&&createPortal(<Dialog title="Article lookup" close={actions.close}>
      <PocketIndex initial={initial} actions={actions}/>
    </Dialog>,host)}
  </>;
}
