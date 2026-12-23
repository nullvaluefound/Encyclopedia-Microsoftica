import { lazy, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, Enhancement } from './Controls';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

const Inspector=lazy(()=>import('./RangeInspector'));

export function RangeButton(){
  const {dispatch,current,atlas,state}=useBench();
  const [open,show]=useState(false);
  const button=useRef<HTMLButtonElement>(null);
  const host=button.current?.closest('.shell');
  if(!atlas.chapter?.lab.calculation||!state.labResult?.outcome)return null;
  const close=()=>show(false);
  return <>
    <button type="button" className="range-button text-link" ref={button} aria-haspopup="dialog"
      onClick={dialogOpener(()=>{dispatch({type:'pause'});show(true);})}>
      <Icon name="trace" size={16}/>Explore range
    </button>
    {open&&host&&createPortal(<Dialog title="Explore range" close={close}>
      <Enhancement loading={<p role="status">Drawing the curve…</p>}
        fallback={<p role="alert">Range preview unavailable. Try the simulator controls.</p>}>
        <Inspector key={current.exampleId} close={close}/>
      </Enhancement>
    </Dialog>,host)}
  </>;
}
