import { focusNextFrame } from './focus';
import { lazy, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Dialog, Enhancement } from './Controls';
import { useBench } from './session';
import { Icon } from './Icon';
import type { RunInputs } from '../../application/run-history.ts';

const History=lazy(()=>import('./RunHistory'));
const Player=lazy(()=>import('./ExperimentPlayer'));

export function RunHistoryButton({label=false}:{label?:boolean}){
  const {atlas,current,state,dispatch}=useBench();
  const launcher=useRef<HTMLButtonElement>(null);
  const [open,show]=useState(false);
  const [row,choose]=useState<RunInputs|null>(null);
  const host=launcher.current?.closest('.shell');
  const count=state.runs[atlas.workflow.id]?.length??0;
  function close(){show(false);choose(null);}
  if(!count&&!open)return null;
  return <>
    <button type="button" className="run-history-button" ref={launcher} aria-haspopup="dialog"
      title={'Simulation history · '+count+' in this tab'} aria-label="Simulation history"
      onClick={event=>{
        event.currentTarget.focus({preventScroll:true});
        dispatch({type:'pause'});
        show(true);
      }}>
      <Icon name="clock" size={16}/>{label&&'History'}<sup>{count}</sup>
    </button>
    {open&&host&&createPortal(<Dialog title={row?'Compare simulations':'Simulation history'} close={close}>
      <Enhancement loading={<p role="status">Loading…</p>}
        fallback={<p role="alert">This view is unavailable. Close it to return to your draft.</p>}>
        {row?<Player key={current.exampleId} close={close} initial={row}/>:
          <History close={close} compare={inputs=>{
            choose(inputs);
            focusNextFrame(()=>{
              const dialog=host.querySelector('dialog:has(.experiment-player)');
              if(dialog)dialog.scrollTop=0;
              host.querySelector<HTMLButtonElement>('dialog [aria-label="Close"]')?.focus({preventScroll:true});
            });
          }}/>}
      </Enhancement>
    </Dialog>,host)}
  </>;
}
