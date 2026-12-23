import { useLayoutEffect, useRef, useState } from 'react';
import { useBench } from './session';
import '../styles/dividers.css';

type Drag={id:number;origin:number;size:number;old:string;value?:number};

export function Divider({vertical=false}:{vertical?:boolean}){
  const {state,dispatch}=useBench();
  const property=vertical?'--inspector-size':'--pad-size';
  const key=vertical?'inspectorWidth':'playgroundHeight';
  const min=vertical?360:180;
  const max=vertical?520:600;
  const label=vertical?'Inspector width':'Playground height';
  const ref=useRef<HTMLHRElement>(null);
  const drag=useRef<Drag|null>(null);
  const [size,update]=useState(min);
  const clamp=(value:number)=>Math.max(min,Math.min(max,Math.round(value)));
  const automatic=state.study.preferences?.[key]===undefined;
  useLayoutEffect(()=>{
    const grip=ref.current;
    const node=grip?.parentElement?.querySelector(vertical?'.dossier':'.workpad');
    if(!node||!grip)return;
    const parent=grip.closest<HTMLElement>('.shell');
    const sync=()=>{
      const rect=node.getBoundingClientRect();
      const measured=vertical?rect.width:rect.height;
      if(measured>0)update(Math.round(measured));
    };
    const observer=new ResizeObserver(sync);
    observer.observe(node);
    sync();
    return ()=>{
      observer.disconnect();
      if(drag.current)parent?.style.setProperty(property,drag.current.old);
      drag.current=null;
    };
  },[vertical,property]);
  function commit(value:number|undefined){
    dispatch({type:'preferences',changes:{[key]:value}});
  }
  function finish(save:boolean){
    const held=drag.current;
    if(!held)return;
    drag.current=null;
    const grip=ref.current;
    if(grip?.hasPointerCapture(held.id))grip.releasePointerCapture(held.id);
    const parent=grip?.closest<HTMLElement>('.shell');
    if(!save||held.value===undefined){
      parent?.style.setProperty(property,held.old);
    }else commit(held.value);
    grip?.removeAttribute('data-drag');
  }
  return (
    // A focusable ARIA separator implements the split-pane keyboard pattern.
    <hr className="pane-divider" ref={ref} tabIndex={0} aria-label={label}
      aria-controls={vertical?'study-inspector':'workpad'} aria-orientation={vertical?'vertical':'horizontal'}
      aria-valuemin={min} aria-valuemax={Math.max(size,max)} aria-valuenow={size}
      aria-valuetext={size+' pixels'+(automatic?' · auto':'')}
      aria-description="Drag or use the arrow keys to adjust. Enter restores auto sizing."
      title={label+' · drag or use arrow keys · double-click to reset'}
      onDoubleClick={()=>commit(undefined)}
      onKeyDown={e=>{
        if(e.key==='Escape'&&drag.current){e.preventDefault();finish(false);return;}
        if(drag.current)return;
        const more=vertical?'ArrowLeft':'ArrowUp';
        const less=vertical?'ArrowRight':'ArrowDown';
        if(![more,less,'Home','End','Enter'].includes(e.key))return;
        e.preventDefault();
        const step=e.shiftKey?40:10;
        commit(e.key==='Enter'?undefined:e.key==='Home'?min:e.key==='End'?max:clamp(size+(e.key===more?step:-step)));
      }}
      onPointerDown={e=>{
        if(e.button!==0||drag.current)return;
        const grip=e.currentTarget;
        const shell=grip.closest<HTMLElement>('.shell');
        if(!shell)return;
        e.preventDefault();
        grip.focus({preventScroll:true});
        grip.setPointerCapture(e.pointerId);
        grip.dataset.drag='true';
        drag.current={id:e.pointerId,origin:vertical?e.clientX:e.clientY,size,old:shell.style.getPropertyValue(property)};
      }}
      onPointerMove={e=>{
        const held=drag.current;
        if(!held||held.id!==e.pointerId)return;
        const delta=held.origin-(vertical?e.clientX:e.clientY);
        if(held.value===undefined&&Math.abs(delta)<2)return;
        held.value=clamp(held.size+delta);
        e.currentTarget.closest<HTMLElement>('.shell')?.style.setProperty(property,held.value+'px');
      }}
      onPointerUp={e=>{if(drag.current?.id===e.pointerId)finish(true);}}
      onPointerCancel={e=>{if(drag.current?.id===e.pointerId)finish(false);}}
      onLostPointerCapture={e=>{if(drag.current?.id===e.pointerId)finish(false);}}/>
  );
}
