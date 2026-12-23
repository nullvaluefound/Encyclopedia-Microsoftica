import { useLayoutEffect, useRef } from 'react';
import { useBench } from './session';

type Target=HTMLElement|SVGElement;
type Pane='architecture'|'context'|'simulation'|'trace';
type Anchor={pane:Pane;original:Target;selector?:string;editor?:boolean};

function anchorFor(element:Target):Anchor|undefined{
  const switcher=element.closest('.pane-switcher');
  if(switcher){
    const pane=document.getElementById('top')?.dataset.pane as Pane;
    return {pane,original:element,selector:pane==='architecture'?'#workbench-content':
      '.pane-divider[aria-orientation="'+(pane==='context'?'vertical':'horizontal')+'"]'};
  }
  if(element.closest('dialog')||!element.closest('#workbench-content'))return;
  if(element.matches('.pane-divider')){
    const pane=element.getAttribute('aria-orientation')==='vertical'?'context':
      element.closest('main')?.querySelector('.workpad .trace')?'trace':'simulation';
    return {pane,original:element,selector:'.pane-switcher [aria-pressed=true]'};
  }
  if(element.closest('.map-player'))return {pane:'trace',original:element,
    selector:element.closest('.mp-steps')?'.workpad [data-event-id][aria-current=step]':'.workpad [data-action="trace"]'};
  if(element.closest('.dossier'))return {pane:'context',original:element};
  if(element.closest('.workpad')){
    const pane=element.closest('.workpad')?.querySelector('.trace')?'trace':'simulation';
    return {pane,original:element,editor:element.matches('.editor')};
  }
  if(!element.closest('.architecture,.learning'))return;
  // The compact projection can replace an SVG connector or graph object
  // with an HTML button for the same record. Find it by canonical identity.
  const item=element.closest<HTMLElement>('[data-node-id],[data-edge-id]');
  if(item){
    const id=item.dataset.nodeId??item.dataset.edgeId;
    if(id)return {pane:'architecture',original:element,selector:
      '.architecture [data-'+(item.dataset.nodeId?'node':'edge')+'-id="'+CSS.escape(id)+'"]'};
  }
  return {pane:'architecture',original:element};
}

// Record focus before a media query hides a pane. Restoring only at a
// layout transition leaves ordinary selections and live playback alone.
export function useReflow(){
  const {current,dispatch,atlas,state}=useBench();
  const context=atlas.workflow.id+'|'+current.route+'|'+state.generation;
  const activeContext=useRef(context);
  useLayoutEffect(()=>{
    activeContext.current=context;
    let compact=matchMedia('(max-width:700px)').matches;
    let narrow=matchMedia('(width < 1199.5px)').matches;
    let last:Anchor|undefined;
    let paneAtFocus:string|undefined;
    let shortcut:HTMLElement|undefined;
    let frame=0;
    let resizeTick=0;
    function capture(){
      const active=document.activeElement;
      paneAtFocus=document.getElementById('top')?.dataset.pane;
      last=active instanceof HTMLElement||active instanceof SVGElement?anchorFor(active):undefined;
      shortcut=active instanceof HTMLElement&&active.closest('.rail,.global-header,.focus-map')?active:undefined;
    }
    function discard(){
      last=undefined;
      shortcut=undefined;
      cancelAnimationFrame(frame);
    }
    function pointer(event:PointerEvent){
      const target=last?.original??shortcut;
      if(!target||!event.composedPath().includes(target))discard();
    }
    function resize(){
      const phone=matchMedia('(max-width:700px)').matches;
      const serial=matchMedia('(width < 1199.5px)').matches;
      const changed=phone!==compact||serial!==narrow;
      const stacked=serial&&!narrow;
      compact=phone;
      narrow=serial;
      const choice=last;
      if(shortcut&&!shortcut.getClientRects().length&&!document.querySelector('dialog[open]')){
        const movesTo=serial?'.rail .menu':shortcut.closest('.rail-path')?
          '.rail-study [aria-label="Learning paths"]':'.rail .all-topics';
        document.querySelector<HTMLElement>(movesTo)?.focus({preventScroll:true});
      }
      if(!changed||!choice||document.querySelector('dialog[open]'))return;
      // A learner can select a new pane after the media query flips but
      // before the resize event arrives. Never revive the old pane then.
      if(stacked&&paneAtFocus!==document.getElementById('top')?.dataset.pane)return;
      if(stacked&&document.getElementById('top')?.dataset.pane!==choice.pane)dispatch({type:'reflow',pane:choice.pane});
      cancelAnimationFrame(frame);
      const tick=++resizeTick;
      let attempts=0;
      function restore(){
        if(context!==activeContext.current||tick!==resizeTick||!choice||document.querySelector('dialog[open]'))return;
        const active=document.activeElement;
        if(active!==document.body&&active?.id!=='workbench-content'&&active!==choice.original&&
          active?.id!=='dossier-title')return;
        const hiddenControl=serial?choice.original.matches('.pane-divider,.map-player *'):!!choice.original.closest('.pane-switcher');
        const element=choice.original.isConnected&&!hiddenControl?choice.original:choice.selector?
          document.querySelector<Target>(choice.selector):null;
        const details=element?.closest('details');
        if(details)details.open=true;
        const destination=choice.editor?element?.shadowRoot?.querySelector<HTMLElement>('.cm-content'):element;
        if(!destination?.getClientRects().length){
          // React Flow mounts its edge portal after measuring the canvas.
          if(++attempts<16)frame=requestAnimationFrame(restore);
          return;
        }
        if(element!==active)destination.focus({preventScroll:true});
        const bounds=destination.getBoundingClientRect();
        const strip=document.querySelector<HTMLElement>('.workbench-tour')??document.querySelector<HTMLElement>('.context-strip');
        const inset=strip&&getComputedStyle(strip).position==='sticky'?strip.offsetHeight+6:0;
        if(bounds.top<inset||bounds.bottom>innerHeight||bounds.left<0||bounds.right>innerWidth)
          destination.scrollIntoView({block:'nearest',inline:'nearest'});
      }
      frame=requestAnimationFrame(restore);
    }
    capture();
    document.addEventListener('focusin',capture);
    document.addEventListener('pointerdown',pointer,true);
    window.addEventListener('resize',resize);
    return ()=>{
      discard();
      document.removeEventListener('focusin',capture);
      document.removeEventListener('pointerdown',pointer,true);
      window.removeEventListener('resize',resize);
    };
  },[context,dispatch]);
}
