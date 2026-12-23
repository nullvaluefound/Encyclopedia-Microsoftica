import {createContext, lazy, useContext, useEffect, useRef, useState} from 'react';
import type { Range } from '../../domain/simulation/recognizer.ts';
import {createPortal} from 'react-dom';
import {Dialog, Enhancement} from './Controls';
import {Icon} from './Icon';
import {useBench} from './session';
import {dialogOpener} from './focus';

const StepPlayer=lazy(()=>import('./StepPlayer'));

type Locate=(range:Range)=>void;
export type StepDestination={current:Locate|null; pending?:{exampleId:string;range:Range}|undefined};
export const StepTarget=createContext<StepDestination>({current:null});

export function useStepTarget(locate:Locate) {
  const target=useContext(StepTarget);
  const {current:{exampleId}}=useBench();
  useEffect(()=>{
    target.current=locate;
    if(target.pending){
      if(target.pending.exampleId===exampleId)locate(target.pending.range);
      target.pending=undefined;
    }
    return ()=>{target.current=null;};
  },[target,locate,exampleId]);
}

export function StepButton(){
  const {current,dispatch}=useBench();
  const target=useContext(StepTarget);
  const [open,show]=useState(false);
  const ref=useRef<HTMLButtonElement>(null);
  const host=ref.current?.closest('.shell');
  function close(){show(false);}
  return <>
    <button type="button" ref={ref} className="step" title="Step through the edited example"
      aria-label="Step through code" aria-haspopup="dialog" onClick={dialogOpener(()=>{
        dispatch({type:'pause'});show(true);
      })}>
      <Icon name="step" size={14}/>Step
    </button>
    {open&&host&&createPortal(<Dialog title="Step through code" close={close}>
      <Enhancement loading={<p role="status">Preparing the example…</p>}
        fallback={<p role="alert">Step view unavailable. Close this view to continue in the editor.</p>}>
        <StepPlayer key={current.exampleId} close={close} locate={range=>target.current?.({...range})}/>
      </Enhancement>
    </Dialog>,host)}
  </>;
}
