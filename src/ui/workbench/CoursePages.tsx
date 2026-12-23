import { useLayoutEffect, useRef, useState } from 'react';
import { Icon } from './Icon';
import '../styles/course-pages.css';

export function usePages<T>(rows:T[], size:number, label:string, criteria:string, initialIndex=0) {
  const initial=Math.floor(Math.max(0,initialIndex)/size);
  const [place,move]=useState({criteria,number:initial});
  const first=useRef<HTMLDivElement>(null);
  const returnFocus=useRef(false);
  const count=Math.ceil(rows.length/size);
  const number=place.criteria===criteria ? Math.max(0,Math.min(place.number,count-1)) : initial;
  if(place.criteria!==criteria)move({criteria,number});
  const start=number*size;
  const end=Math.min(rows.length,start+size);
  const page=rows.slice(start,end);
  const range=(offset:number)=>`${offset+1}–${Math.min(rows.length,offset+size)}`;
  const summary=rows.length===0?'0':count>1?range(start)+' of '+rows.length:String(rows.length);

  // Move focus in the same commit as a page change. A deferred frame can
  // take keyboard input away from the filter after the learner has moved on.
  useLayoutEffect(()=>{
    if(!returnFocus.current)return;
    returnFocus.current=false;
    first.current?.scrollIntoView({block:'start'});
    first.current?.querySelector('select')?.focus({preventScroll:true});
  });

  function jump(index:number,returnToTop=false) {
    if(index<0||index>=count)return;
    returnFocus.current=returnToTop;
    move({criteria,number:index});
  }
  function buttons(bottom:boolean) {
    if(count<2)return null;
    return <div className="course-pager" ref={bottom?null:first}>
      <button aria-label={'Previous '+label} type="button" aria-disabled={number===0}
        onClick={()=>jump(number-1,bottom)}><Icon name="back"/></button>
      {bottom ? <span>{summary} {label}</span> :
        <select aria-label={'Page of '+label} value={number} onChange={e=>jump(Number(e.target.value))}>
          {Array.from({length:count},(_,i)=><option key={range(i*size)} value={i}>{range(i*size)} of {rows.length}</option>)}
        </select>}
      <button aria-label={'Next '+label} type="button" aria-disabled={number===count-1}
        onClick={()=>jump(number+1,bottom)}><Icon name="next"/></button>
    </div>;
  }
  return {page,summary,start,top:buttons(false),bottom:buttons(true)};
}
