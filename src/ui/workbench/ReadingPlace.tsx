import { useLayoutEffect, useRef, useState } from 'react';
import { ArticleLookup } from './ArticleLookup';
import { Icon } from './Icon';
import { useBench } from './session';
import { dialogOpener } from './focus';
import '../styles/reading-place.css';

type Place={id:string;offset:number};
export type Places=Map<string,Place>;

// A CSS breakpoint can precede delivery of its media-query event by several
// frames. Keep a new jump until the scroller for the live layout sees it.
const requested=new WeakMap<HTMLElement,HTMLElement>();

function topEdge() {
  if (!matchMedia('(width < 1199.5px) and (min-height:620px)').matches) return 0;
  return document.querySelector('.context-strip')?.getBoundingClientRect().height??0;
}

export function reachTerm(id:string){
  const button=document.querySelector<HTMLButtonElement>('#article [data-term="'+CSS.escape(id)+'"]');
  const article=button?.closest('article');
  if(!button||!article)return;
  requested.set(article,button);
  button.focus({preventScroll:true});
  button.scrollIntoView({block:'center'});
}

export function jump(key:string,focus=true) {
  const target=document.getElementById('reading-'+key);
  const article=target?.closest('article');
  if(target&&article)requested.set(article,target);
  if(focus)target?.focus({preventScroll:true});
  target?.scrollIntoView({block:'start'});
}

// Only keep section names and offsets in the current tab. A location can
// survive reflow even when a full-size article becomes a single phone pane.
export function ReadingPlace({places,browse}:{
  places:Places;browse():void;
}){
  const {atlas,current}=useBench();
  const topic=atlas.workflow.id;
  const bar=useRef<HTMLElement>(null);
  const choose=useRef<HTMLSelectElement>(null);
  const [narrow,setNarrow]=useState(()=>matchMedia('(width < 1199.5px)').matches);
  const visible=!narrow||current.pane==='architecture';
  useLayoutEffect(()=>{
    const media=matchMedia('(width < 1199.5px)');
    const resize=()=>setNarrow(media.matches);
    media.addEventListener('change',resize);
    return ()=>media.removeEventListener('change',resize);
  },[]);

  useLayoutEffect(()=>{
    const header=bar.current;
    const scroller=header?.closest('article');
    const menu=choose.current;
    if(!scroller||!header||!menu||!visible)return;
    const nodes=[...scroller.querySelectorAll<HTMLElement>('[data-reading-place]')].reverse();
    // WebKit can expose the new CSS scroll container before a MediaQueryList
    // delivers its new value. Never measure one with the other's coordinates.
    const live=()=>!!scroller.clientHeight&&narrow===(getComputedStyle(scroller).overflowY==='visible');
    const root=narrow?window:scroller;
    let restoring=true;
    const edge=()=>narrow?topEdge():scroller.getBoundingClientRect().top+scroller.clientTop;
    const sticky=()=>getComputedStyle(header).position==='sticky'?header.offsetHeight:0;
    const update=()=>{
      if(restoring||!live())return;
      requested.delete(scroller);
      const bounds=scroller.getBoundingClientRect();
      const reading=narrow?Math.max(0,edge()-bounds.top):scroller.scrollTop;
      const overflow=narrow?bounds.height-innerHeight+edge():scroller.scrollHeight-scroller.clientHeight;
      const reached=reading>=overflow-2;
      const percent=overflow>1?Math.min(1,reading/overflow):1;
      header.style.setProperty('--read-through',(percent*100)+'%');
      const start=edge()+sticky();
      const node=nodes.find(item=>item.getBoundingClientRect().top<=start+24);
      const id=node?.dataset.readingPlace;
      if(menu!==document.activeElement)menu.value=reached?'check':id??'title';
      if(reading<=5){places.delete(topic);return;}
      if(node && id)places.set(topic,{id,offset:node.getBoundingClientRect().top-start});
    };
    const remembered=places.get(topic);
    const metrics=()=>{
      scroller.style.setProperty('--strip-space',topEdge()+'px');
      scroller.style.setProperty('--menu-space',sticky()+'px');
    };
    metrics();
    const restore=()=>{
      if(!live()){
        restoring=false;
        return;
      }
      restoring=false;
      metrics();
      const fresh=requested.get(scroller);
      if(fresh){
        fresh.scrollIntoView({block:fresh.hasAttribute('data-term')?'center':'start'});
        update();
        return;
      }
      const node=nodes.find(item=>item.dataset.readingPlace===remembered?.id);
      if(menu===document.activeElement&&!sticky()){
        // In a short window the section control scrolls with the page.
        // Keep it visible when it was the explicit jump destination.
        menu.scrollIntoView({block:'center'});
        update();
        return;
      }
      if(remembered && node){
        if(menu===document.activeElement)menu.value=remembered.id;
        const distance=node.getBoundingClientRect().top-edge()-sticky()-remembered.offset;
        if(narrow)window.scrollBy(0,distance);
        else scroller.scrollTop+=distance;
      }else if(narrow){
        document.getElementById('workbench-content')?.scrollIntoView({block:'start'});
      }else scroller.scrollTop=0;
      update();
    };
    // Let pane switches and native Back/Forward scrolling settle first.
    const id=requestAnimationFrame(restore);
    function resize(){metrics();update();}
    root.addEventListener('scroll',update,{passive:true});
    window.addEventListener('resize',resize);
    return ()=>{
      cancelAnimationFrame(id);
      window.removeEventListener('resize',resize);
      root.removeEventListener('scroll',update);
    };
  },[narrow,places,topic,visible]);

  return <nav className="read-place" ref={bar} aria-label="Reading navigation">
    <div className="bar">
    <button type="button" className="text-link" aria-haspopup="dialog" onClick={dialogOpener(browse)}>
      <Icon name="book" size={16}/>Articles
    </button>
    </div>
    <select aria-label="Article section" ref={choose} onChange={event=>jump(event.target.value)}
      onKeyDown={event=>{
        if(event.key==='Enter')return;
        if(event.altKey || event.ctrlKey || event.metaKey)return;
        const input=event.currentTarget;
        const target=new Map([['ArrowDown',1],['ArrowUp',-1],['Home',-input.length],['End',input.length]]).get(event.key);
        if(target===undefined)return;
        event.preventDefault();
        input.selectedIndex=Math.max(0,Math.min(input.length-1,input.selectedIndex+target));
        jump(input.value,false);
      }}>
      <option value="title">Introduction</option>
      <option value="diagram">Interactive path</option>
      <option value="steps">How it works</option>
      {atlas.events.map((event,i)=><option key={event.id} value={'step-'+i}>
        {i+1} · {atlas.node(event.componentId).shortTitle} · {event.title}
      </option>)}
      <option value="limit">Scope and limits</option>
      <option value="experiment">Experiment</option>
      <option value="glossary">Key terms</option>
      <option value="references">References</option>
      <option value="check">Knowledge check</option>
    </select>
    <ArticleLookup jumpTo={jump} reachTerm={reachTerm}/>
    <button type="button" title="Go to current trace step" className="text-link"
      aria-label="Go to current trace step" onClick={()=>jump('step-'+atlas.workflow.eventIds.indexOf(current.traceId))}>
      <Icon name="trace" size={16}/><span>Current step</span>
    </button>
  </nav>;
}
