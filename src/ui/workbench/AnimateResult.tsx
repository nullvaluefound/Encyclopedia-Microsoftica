import { lazy, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, Enhancement } from './Controls';
import { Icon } from './Icon';
import { useBench } from './session';

const Player=lazy(()=>import('./ExperimentPlayer'));

export function AnimateResult(){
  const {dispatch,current}=useBench();
  const [open,show]=useState(false);
  const launcher=useRef<HTMLButtonElement>(null);
  const host=launcher.current?.closest('.shell');
  const close=()=>show(false);
  return <>
    <button type="button" ref={launcher} className="animate-result" aria-haspopup="dialog"
      title="Play and compare two simulations" onClick={e=>{
        e.currentTarget.focus({preventScroll:true});
        dispatch({type:'pause'});
        show(true);
      }}>
      <Icon name="play" size={14}/>Animate result
    </button>
    {open&&host&&createPortal(<Dialog title="Compare simulations" close={close}>
      <Enhancement loading={<p role="status">Loading player…</p>}
        fallback={<p role="alert">The player is unavailable. Close this view to continue in the simulator.</p>}>
        <Player key={current.exampleId} close={close}/>
      </Enhancement>
    </Dialog>,host)}
  </>;
}
