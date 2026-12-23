import { useEffect, useRef } from 'react';

// When the OS hides overlay scrollbars, give the long detail panes a persistent
// position cue. Native scrolling, the gutter and every hit target stay intact.
export function PanePosition(){
  const marker=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const line=marker.current;
    const pane=line?.parentElement;
    if(!pane||!line||typeof ResizeObserver==='undefined')return;
    let frame=0;
    const draw=()=>{
      frame=0;
      const height=pane.clientHeight;
      const overflow=pane.scrollHeight-height;
      const style=getComputedStyle(pane);
      const ordinary=pane.offsetWidth-pane.clientWidth>2;
      const active=height>60&&overflow>2&&!ordinary&&style.overflowY==='auto';
      line.hidden=!active;
      if(!active)return;
      const track=height-parseFloat(style.paddingTop)-8;
      const size=Math.max(26,track*height/pane.scrollHeight);
      const value=Math.max(0,Math.min(1,pane.scrollTop/overflow));
      line.style.setProperty('--pane-inset',parseFloat(style.paddingRight)-2+'px');
      line.style.setProperty('--pane-track',track+'px');
      line.style.setProperty('--pane-height',size+'px');
      line.style.setProperty('--pane-offset',Math.round((track-size)*value)+'px');
    };
    function schedule(){if(!frame)frame=requestAnimationFrame(draw);}
    const sizes=new ResizeObserver(schedule);
    const watch=()=>{
      sizes.disconnect();
      sizes.observe(pane);
      for(const child of pane.children)if(child!==line)sizes.observe(child);
      schedule();
    };
    const changes=new MutationObserver(watch);
    changes.observe(pane,{childList:true});
    watch();
    pane.addEventListener('scroll',schedule,{passive:true});
    return ()=>{
      cancelAnimationFrame(frame);
      sizes.disconnect();
      changes.disconnect();
      pane.removeEventListener('scroll',schedule);
    };
  },[]);
  return <span hidden aria-hidden="true" ref={marker} className="pane-position"/>;
}
