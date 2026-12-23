import { useEffect, useRef } from 'react';
import { useBench } from './session';

// On a phone the answer is below the editor. Follow a new submission with
// keyboard focus as well as the viewport. A cached answer may reappear when
// changing lessons or returning to the editor and should never pull focus.
export function useResultPane(sizeError:boolean) {
  const {state,current}=useBench();
  const {stale,diagnostic,simulation,labResult}=state;
  const result=diagnostic??simulation??labResult;
  const output=useRef<HTMLElement>(null);
  const previous=useRef({example:current.exampleId,result});
  useEffect(()=>{
    const changed=previous.current.example===current.exampleId&&previous.current.result!==result;
    previous.current={example:current.exampleId,result};
    const panel=output.current;
    if(!panel)return;
    if(result||sizeError||stale)panel.scrollTo({top:0});
    if(!changed||!result||current.pane!=='simulation'||!window.matchMedia('(max-width:720px)').matches)return;
    if(document.querySelector('dialog[open]'))return;
    panel.focus({preventScroll:true});
    panel.scrollIntoView({block:'start'});
  },[result,current.exampleId,current.pane,sizeError,stale]);
  return output;
}
