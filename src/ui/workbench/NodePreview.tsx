import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import type { Component } from '../../domain/atlas.ts';
import type { Box } from '../../domain/layout.ts';
import { previewBox } from '../../domain/preview.ts';
import { focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { useMap } from './map-context';

type PreviewProps={
  node:Component;box:Box;rail:RefObject<HTMLDivElement|null>;enter:boolean;
  hold(on:boolean):void;close(restore:boolean):void;
};

export function NodePreview({node,box,rail,hold,close,enter}:PreviewProps) {
  const {atlas,dispatch}=useMap();
  const container=useRef<HTMLElement>(null);
  const shell=rail.current?.closest('.shell');
  const [place,position]=useState<ReturnType<typeof previewBox>>();
  const [using,active]=useState(false);
  const count=atlas.related(node.id).length;
  useLayoutEffect(()=>{
    const view=rail.current;
    const el=container.current;
    if(!view || !el)return;
    const update=()=>{
      const inner=el.querySelector<HTMLElement>('.preview-body');
      const rect=view.getBoundingClientRect();
      if(!inner||!rect.width||!rect.height){position(undefined);return;}
      const trigger={...box,x:rect.left+box.x-view.scrollLeft,y:rect.top+box.y-view.scrollTop};
      if(trigger.y+trigger.height<rect.top || trigger.y>rect.bottom || trigger.x+trigger.width<rect.left || trigger.x>rect.right){
        position(undefined);return;
      }
      const sticky=document.querySelector('.context-strip');
      const offset=sticky&&getComputedStyle(sticky).position==='sticky'?Math.max(0,sticky.getBoundingClientRect().bottom):0;
      const frame={x:0,y:offset,width:document.documentElement.clientWidth,height:window.innerHeight-offset};
      const area={x:rect.left,y:rect.top,width:rect.width,height:rect.height};
      const measured=inner.offsetHeight+2;
      const near=previewBox(area,trigger,measured);
      const fits=near.height>=measured&&near.y>=offset&&near.y+near.height<=window.innerHeight
        && near.x>=0 && near.x+near.width<=frame.width;
      position(fits?near:previewBox(frame,trigger,measured));
    };
    update();
    const observer=new ResizeObserver(update);
    observer.observe(el.querySelector('.preview-body')??el);
    observer.observe(view);
    window.addEventListener('scroll',update,true);
    window.addEventListener('resize',update);
    return ()=>{
      observer.disconnect();
      window.removeEventListener('scroll',update,true);
      window.removeEventListener('resize',update);
    };
  },[box,rail]);
  const placed=!!place;
  useLayoutEffect(()=>{
    if(enter&&placed){
      const target=container.current?.querySelector<HTMLButtonElement>('.inspect-preview');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest',inline:'nearest'});
    }
  },[enter,placed]);
  function go(sources:boolean){
    close(false);
    dispatch({type:'select',id:node.id,sources});
    focusAfterOpen('context');
  }
  const tabIndex=enter||using?0:-1;
  if(!shell)return null;
  return createPortal(<section className="map-tooltip" data-layer={node.layer} ref={container}
    aria-label={'Preview of '+node.title}
    data-side={place?.side} style={place?{top:place.y,left:place.x,width:place.width,maxHeight:place.height}:{visibility:'hidden'}}
    onPointerEnter={()=>hold(true)} onPointerLeave={()=>hold(false)}
    onFocus={()=>{active(true);hold(true);}}
    onMouseDownCapture={event=>{
      // A pointer press in a keyboard-opened preview can otherwise blur the
      // first action and unmount the entire card before click in WebKit.
      if(event.target instanceof Element && event.target.closest('button') &&
          event.currentTarget.contains(document.activeElement))event.preventDefault();
    }}
    onBlur={event=>{
      if(!event.currentTarget.contains(event.relatedTarget)){active(false);hold(false);close(false);}
    }}>
    <div className="preview-scroll">
      <div className="preview-body">
        <div className="bar"><b>{node.title}</b>
          <button type="button" className="close-preview" aria-label="Close preview" tabIndex={tabIndex}
            onClick={()=>close(true)}><Icon name="close" size={15}/></button></div>
        <p>{node.responsibility}</p>
        <div className="actions">
          <button type="button" className="text-link inspect-preview" tabIndex={tabIndex} onClick={()=>go(false)}>
            Inspect · {count} {count===1?'link':'links'}<Icon name="next" size={15}/>
          </button>
          <button type="button" className="text-link" tabIndex={tabIndex} onClick={()=>go(true)}><Icon name="book" size={15}/>Sources</button>
        </div>
      </div>
    </div>
  </section>,shell);
}
