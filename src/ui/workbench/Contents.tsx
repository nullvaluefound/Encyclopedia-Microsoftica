import { useLayoutEffect, useRef, type KeyboardEvent } from 'react';
import type { WindowsCatalog } from '../../domain/content/catalog-schema.ts';
import type { overall } from '../../domain/learning.ts';
import { reading } from '../../domain/reference.ts';
import { useBench } from './session';
import { Icon, type Glyph } from './Icon';
import { symbols,layerLabels } from './labels';
import { focusAfterOpen, focusNextFrame } from './focus';
import '../styles/contents.css';

const icons:Record<string,Glyph>={
  essentials:'layers',execution:'ram',files:'drive',devices:'usb',desktop:'pc',media:'gpu',
  runtimes:'blocks',connectivity:'network',operations:'settings',infrastructure:'storage',
};
type Branch=WindowsCatalog['contents'][number];
type Topic=ReturnType<typeof overall>['topics'][number];
const members=(area:Branch)=>area.sections.flatMap(section=>section.topics);
type Props={areas:Branch[]; topics:Topic[]; selected:string; change(id:string):void; close():void};

function navigate(event:KeyboardEvent<HTMLElement>,selector:string,other:HTMLElement|null){
  if(event.key==='ArrowRight'&&other){
    event.preventDefault();
    other.focus();
    return;
  }
  const rows=Array.from(event.currentTarget.querySelectorAll<HTMLElement>(selector));
  const index=rows.findIndex(row=>row===event.target);
  if(index<0)return;
  const position=event.key==='Home'?0:event.key==='End'?rows.length-1:
    event.key==='ArrowDown'?index+1:event.key==='ArrowUp'?index-1:undefined;
  if(position===undefined)return;
  event.preventDefault();
  rows[position]?.focus();
}

function showRow(container:HTMLElement|null,element:HTMLElement|null|undefined){
  if(!container||!element)return;
  const bounds=container.getBoundingClientRect(),row=element.getBoundingClientRect();
  if(row.top<bounds.top||row.bottom>bounds.bottom){
    container.scrollTop+=row.top-bounds.top-(bounds.height-row.height)/2;
  }
}

export function Contents({areas,topics,selected,change,close}:Props){
  const {atlas,dispatch,state}=useBench();
  const index=new Map(topics.map(topic=>[topic.id.slice(9),topic]));
  const area=areas.find(entry=>members(entry).includes(selected));
  const section=area?.sections.find(group=>group.topics.includes(selected));
  const current=index.get(selected);
  const left=useRef<HTMLFieldSetElement>(null);
  const middle=useRef<HTMLFieldSetElement>(null);
  const preview=useRef<HTMLDivElement>(null);
  const heading=useRef<HTMLHeadingElement>(null);
  const dropdown=useRef<HTMLSelectElement>(null);
  const goToSection=useRef(false);
  useLayoutEffect(()=>{
    const active=middle.current?.querySelector<HTMLElement>('[data-key="'+selected+'"] .shelf-link');
    showRow(left.current,left.current?.querySelector('[aria-pressed=true]'));
    showRow(middle.current,active);
    if(preview.current)preview.current.scrollTop=0;
    if(goToSection.current&&middle.current){
      goToSection.current=false;
      middle.current.scrollTop=0;
    }
  },[selected]);
  if(!area||!section||!current)return null;
  const topic=atlas.directory.slices.get(current.id);
  if(!topic)return null;
  const article=reading(atlas,current.id);
  const completed=!!state.study.practice?.[current.id];
  const activeId=atlas.workflow.id.slice(9);
  const target=()=>middle.current?.querySelector<HTMLElement>('.shelf-link[aria-pressed=true]')??null;
  function selectArea(entry:Branch){
    const candidates=members(entry);
    const first=candidates.includes(activeId)?activeId:candidates[0];
    if(first&&entry!==area){
      goToSection.current=first!==activeId;
      change(first);
    }
  }
  function inspect(key:string){
    change(key);
    if(window.matchMedia('(max-width:760px)').matches){
      focusNextFrame(()=>{
        heading.current?.focus({preventScroll:true});
        preview.current?.scrollIntoView({block:'start'});
      });
    }
  }
  function open(key:string,as:'editor'|'article'|'map'|'api'|'context',component?:string){
    const id='workflow.'+key;
    const slice=atlas.directory.slices.get(id);
    if(!slice)return;
    close();
    dispatch({type:'topic',id,route:as==='article'||as==='api'?as:'explore',
      pane:as==='editor'?'simulation':as==='context'?'context':'architecture',
      ...(component?{selectedId:component}:as==='editor'||as==='api'?{selectedId:slice.anchor}:{})});
    focusAfterOpen(as);
  }
  const selectedName=area.title+' › '+section.title;
  return <>
    <div className="directory-selectors">
      <label>Area<select ref={dropdown} value={area.id} onChange={e=>{
        const next=areas.find(a=>a.id===e.target.value);
        if(next)selectArea(next);
      }}>{areas.map(entry=><option key={entry.id} value={entry.id}>{entry.title}</option>)}</select></label>
      <label>Section<select value={section.title} onChange={e=>{
        const key=area.sections.find(s=>s.title===e.target.value)?.topics[0];
        if(key)change(key);
      }}>{area.sections.map(entry=><option key={entry.title}>{entry.title}</option>)}</select></label>
    </div>
    <div className="directory-grid" data-branch={area.id}>
      <fieldset className="shelf-areas" aria-label="Windows areas" ref={left}
        onKeyDown={e=>navigate(e,'button',target())}>
        {areas.map(entry=><button key={entry.id} type="button" data-branch={entry.id}
          aria-pressed={entry===area} onClick={()=>selectArea(entry)}>
          <Icon name={icons[entry.id]??'folder'}/><span>{entry.title}</span>
          <small>{members(entry).length}</small>
        </button>)}
      </fieldset>
      <fieldset className="shelf-branches" aria-label="Sections and topics" ref={middle}
        onKeyDown={e=>{
          if(e.key==='ArrowLeft'){
            e.preventDefault();
            if(dropdown.current?.offsetHeight)dropdown.current.focus();
            else left.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]')?.focus();
          }else navigate(e,'.shelf-link,.shelf-section',heading.current);
        }}>
        {area.sections.map(group=><div key={group.title} className="shelf-block" data-open={section===group}>
          <button className="shelf-section" type="button" aria-expanded={section===group} aria-disabled={section===group}
            onClick={()=>{if(group!==section&&group.topics[0])change(group.topics[0]);}}>
            <Icon name={section===group?'caret':'arrow'} size={16}/><span>{group.title}</span><small>{group.topics.length}</small>
          </button>
          {section===group&&<ul>{group.topics.map(key=>{
            const item=index.get(key);
            if(!item)return null;
            return <li key={item.id} data-key={key} data-current={selected===key}>
              <button type="button" className="shelf-link" aria-pressed={selected===key}
                onClick={()=>inspect(key)}>
                {item.label}
                {item.done===item.total&&<span><span className="sr">Checks passed</span><Icon name="check" size={15}/></span>}
              </button>
              <button type="button" data-destination={item.id} aria-label={'Open '+item.label+' map'}
                title={'Open '+item.label+' map'} onClick={()=>open(key,'map')}><Icon name="next" size={16}/></button>
            </li>;
          })}</ul>}
        </div>)}
      </fieldset>
      <div className="shelf-preview" ref={preview}>
        <button className="shelf-back" type="button" onClick={()=>target()?.focus()}><Icon name="up" size={15}/>Back to topics</button>
        <div aria-live="polite" aria-atomic="true">
          <span className="shelf-trail">{selectedName}</span>
          <h3 ref={heading} tabIndex={-1}>{current.label}</h3>
          <p>{current.title}</p>
        </div>
        <div className="actions">
          <button type="button" className="primary" onClick={()=>open(selected,'map')}><Icon name="diagram" size={16}/>Open map</button>
          <button type="button" onClick={()=>open(selected,'editor')}><Icon name="lab" size={16}/>{completed?'Revisit lab':'Try lab'}</button>
          <button type="button" onClick={()=>open(selected,'api')}><Icon name="source" size={16}/>API</button>
        </div>
        {article&&<button className="shelf-article" type="button" onClick={()=>open(selected,'article')}>
          <span><Icon name="book" size={15}/>Read article</span>
          <b>{article.question}</b>
          <span>{article.answer}</span>
        </button>}
        <div className="shelf-data"><b>{topic.call}</b><small>{current.done} of {current.total} checks passed</small></div>
        <h4>Components · {topic.records.components.length}</h4>
        <ul className="shelf-nodes">{topic.records.components.map(node=>
          <li key={node.id}><button type="button" data-layer={node.layer} onClick={()=>open(selected,'context',node.id)}>
            <Icon name={symbols[node.componentType]} size={16}/><span>{node.title}</span>
            <small>{layerLabels[node.layer][0]}</small>
          </button></li>
        )}</ul>
      </div>
    </div>
  </>;
}
