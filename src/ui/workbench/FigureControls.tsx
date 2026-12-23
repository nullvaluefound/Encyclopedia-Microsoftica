import type { ReactNode } from 'react';
import '../styles/figure-controls.css';

type OptionList={title:string; labels:readonly string[]; active:number; choose(index:number):void};
export function ExploreOptions({title,labels,active,choose}:OptionList){
  return <fieldset className="figure-picker">
    <legend>{title}</legend>
    <div>{labels.map((label,index)=>
      <button type="button" key={label} aria-pressed={index===active}
        onClick={()=>choose(index)}>{label}</button>)}</div>
  </fieldset>;
}

export function Readout({label,children}:{label:ReactNode;children:ReactNode}){
  return <div className="chip-readout" role="status" aria-atomic="true"><b>{label}</b><span>{children}</span></div>;
}

export function Probe({summary,children}:{summary:string;children:ReactNode}){
  return <div className="figure-probe">
    <span className="sr">{summary}</span>{children}
  </div>;
}

export function Rail({items,active}:{items:readonly string[];active:number}){
  return <div className="figure-rail">
    {items.map((text,i)=><span key={text} data-current={i===active} data-earlier={i<active}>{text}</span>)}
  </div>;
}
