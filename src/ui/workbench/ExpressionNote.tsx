import {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {previewBox} from '../../domain/preview.ts';
import type {CodeProbe} from '../../application/ports.ts';
import type {Inspection} from '../../application/inspect-expression.ts';
import {focusAfterOpen} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';

export type Note={item:Inspection;box:NonNullable<CodeProbe['box']>;anchor:number;key:string};

export function ExpressionNote({note,host,hold,explain,close}:{
  note:Note;host:Element;hold(inside:boolean):void;explain():void;close():void;
}){
  const {atlas,dispatch,current}=useBench();
  const {item,box,anchor}=note;
  const ref=useRef<HTMLElement>(null);
  const [placement,setPlacement]=useState<ReturnType<typeof previewBox>>();
  const event=atlas.events[anchor];
  const node=event&&atlas.node(event.componentId);
  useLayoutEffect(()=>{
    const panel=ref.current;
    const inside=panel?.querySelector<HTMLElement>('.preview-body');
    if(!inside)return;
    function positionNote(){
      if(!inside)return;
      const strip=host.querySelector('.context-strip');
      const y=strip&&getComputedStyle(strip).position==='sticky'?Math.max(0,strip.getBoundingClientRect().bottom):0;
      const bounds={x:0,y,width:document.documentElement.clientWidth,height:Math.max(0,window.innerHeight-y)};
      setPlacement(previewBox(bounds,box,inside.offsetHeight+2));
    }
    positionNote();
    const observer=new ResizeObserver(positionNote);
    observer.observe(inside);
    return ()=>observer.disconnect();
  },[box,host]);
  useEffect(()=>{
    const outside=(event:Event)=>{
      if(event.target instanceof Node&&ref.current?.contains(event.target))return;
      close();
    };
    window.addEventListener('scroll',outside,true);
    window.addEventListener('pointerdown',outside,true);
    window.addEventListener('resize',outside);
    return ()=>{
      window.removeEventListener('scroll',outside,true);
      window.removeEventListener('pointerdown',outside,true);
      window.removeEventListener('resize',outside);
    };
  },[close]);
  if(!node)return null;
  function visit(){
    close();
    dispatch({type:'step',index:anchor});
    dispatch({type:'view',projection:current.projection});
    focusAfterOpen('map');
  }
  return createPortal(<section className="map-tooltip expression-note" ref={ref} data-layer={node.layer}
    aria-label={'Code preview · '+item.title} data-side={placement?.side}
    onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}
    onFocus={()=>hold(true)} onBlur={e=>{if(!e.currentTarget.contains(e.relatedTarget))close();}}
    onMouseDownCapture={e=>{if(e.target instanceof Element&&e.target.closest('button'))e.preventDefault();}}
    style={placement?{top:placement.y,left:placement.x,width:placement.width,maxHeight:placement.height}:{visibility:'hidden'}}>
    <div className="preview-scroll"><div className="preview-body">
      <div className="bar"><div><small>{item.label}</small><b>{item.title}</b></div>
        <button type="button" tabIndex={-1} className="close-preview" aria-label="Close code preview" onClick={close}><Icon name="close" size={15}/></button>
      </div>
      <p>{item.detail}</p>
      <div className="actions">
        <button type="button" tabIndex={-1} className="text-link" onClick={explain}><Icon name="book" size={15}/>Explain · F2</button>
        <button type="button" tabIndex={-1} className="text-link" onClick={visit} aria-label={'Show '+node.title+' on map'}>
          <Icon name="diagram" size={15}/>{node.shortTitle}
        </button>
      </div>
    </div></div>
  </section>,host);
}
