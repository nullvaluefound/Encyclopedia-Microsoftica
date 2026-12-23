import {useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Directory} from '../../domain/content/catalog.ts';
import {subjects,type Topic,type Bridge} from '../../domain/topic-network.ts';
import {initialDialogFocus} from './focus';
import '../styles/topic-finder.css';
import {Icon} from './Icon';
import {usePages} from './CoursePages';

type Props={
  sorted:Topic[]; directory:Directory; paths:Map<string,Bridge[]>;
  start:boolean; origin:string; target:string; choose(id:string):void;
};

const clean=(s:string)=>s.normalize('NFKC').toLowerCase().trim();

export function TopicFinder({sorted,directory,paths,start,origin,target,choose}:Props){
  const [text,type]=useState('');
  const [group,select]=useState('');
  const [scope,limit]=useState('');
  const field=useRef<HTMLInputElement>(null);
  useLayoutEffect(()=>initialDialogFocus(field.current,()=>field.current?.focus({preventScroll:true})),[]);
  const query=clean(text);
  const items=useMemo(()=>sorted.map(item=>{
    const slice=directory.slices.get(item.id);
    const {call,records}=slice??{};
    const question=directory.catalog?.articles[item.id.slice(9)]?.question;
    const title=records?.workflows[0]?.title;
    const terms=[item.label,item.id,item.group,call,title,question,
      ...(records?.components.flatMap(c=>[c.id,c.title,c.shortTitle,...c.aliases])??[])];
    return {item,call,title,terms:clean(terms.join(' '))};
  }),[sorted,directory]);
  const filter=useMemo(()=>{
    const words=query.split(/\s+/u);
    const matches=items.filter(({item,terms})=>{
      if(!start&&origin===item.id||group&&group!==item.group)return false;
      const length=paths.get(item.id)?.length;
      if(!start&&scope&&(scope==='direct'?length!==1:!length||length<2))return false;
      return words.every(word=>terms.includes(word));
    });
    const priority=(row:typeof items[number])=>{
      if(query){
        const label=clean(row.item.label),name=clean(row.call??'');
        if([label,name,row.item.id.slice(9)].includes(query))return -2;
        if(label.startsWith(query)||name.startsWith(query))return -1;
      }
      return start?0:paths.get(row.item.id)?.length??0;
    };
    return matches.sort((a,b)=>priority(a)-priority(b));
  },[query,items,group,start,scope,paths,origin]);
  const {page,summary,top,bottom}=usePages(filter,5,'matching topics',JSON.stringify([query,group,scope,start,origin]));
  const selected=start?origin:target;
  const first=page[0]?.item.id;
  const which=start?'starting topic':'destination';
  return <section className="topic-finder" aria-label="Find a route endpoint">
    <p>{start?'Choose a starting topic. Picking the current destination reverses the route.':
      <>From <strong>{sorted.find(item=>item.id===origin)?.label}</strong> · Direct topics share a component. Indirect routes cross other maps.</>}</p>
    <div className="finder-tools" data-start={start}>
      <label>Search by topic, API or component
        <input type="search" ref={field} aria-label={'Find '+which} enterKeyHint="go" autoComplete="off" maxLength={100} placeholder="Try USB or ReadFile" value={text}
          onChange={e=>type(e.target.value)} onKeyDown={e=>{
            if(e.nativeEvent.isComposing)return;
            if(e.key==='Enter'&&first){e.preventDefault();choose(first);}
            if(e.key==='Escape'&&text){e.preventDefault();e.stopPropagation();type('');}
          }}/>
      </label>
      <label>Group<select value={group} onChange={e=>select(e.target.value)}>
        <option value="">All groups</option>{subjects.map(s=><option key={s}>{s}</option>)}
      </select></label>
      {!start&&<label>Route<select value={scope} onChange={e=>limit(e.target.value)}>
        <option value="">Any route</option><option value="direct">Direct</option><option value="indirect">Indirect</option>
      </select></label>}
      <button type="button" className="text-link" onClick={()=>{type('');select('');limit('');field.current?.focus();}}>
        <Icon name="reset" size={15}/>Clear
      </button>
    </div>
    <div className="finder-count">
      <small role="status">{summary} {filter.length===1?'match':'matches'}</small>{top}
    </div>
    {page.length?<ul>{page.map(({item,call,title})=>{
      const distance=paths.get(item.id)?.length??0;
      const chosen=selected===item.id;
      const tip=start?item.group:distance===1?'Direct':distance+' stops';
      return <li key={item.id}><button type="button" data-subject={item.group} data-place={item.id}
        aria-current={chosen?'true':undefined} onClick={()=>choose(item.id)}>
        <span className="place-info"><b>{item.label}</b><code>{call}</code><small>{title}</small></span>
        <span className="place-type">{tip}<Icon name={chosen?'check':'next'} size={16}/></span>
      </button></li>;
    })}</ul>:<p>No matching maps. Try one word or clear the filters.</p>}
    {bottom}
  </section>;
}
