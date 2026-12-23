import { useEffect, useLayoutEffect, useRef, type Dispatch, type SetStateAction } from 'react';
import { stages, tourTask, tourView, type Tour } from '../../application/tour.ts';
import { editorTarget, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export function GuidedTour({tour,change,restorePanels}:{tour:Tour;change:Dispatch<SetStateAction<Tour|null>>;restorePanels():void}){
  const {atlas,state,current,dispatch}=useBench();
  const task=tourTask(atlas,state,tour);
  const message=useRef<HTMLDivElement>(null);
  const step=stages.indexOf(tour.stage);
  const final=step===stages.length-1;
  const chapter=atlas.chapter;
  const option=chapter?chapter.lab.options.findIndex(o=>o.value===tour.target):Number(tour.target==='none');
  const selector=tour.stage==='Map'?'#architecture-workspace button[data-node-id="'+CSS.escape(tour.anchor)+'"]':
    tour.stage==='Sources'?'#dossier-tab-tab-2':
    tour.stage==='Trace'?'#workpad [data-action="next"]':
    tour.stage==='Check'?'.knowledge input, .knowledge .actions button:not(.text-link), .knowledge .actions button':
    task.control==='Find editor'?'editor':
    task.control==='Find Simulate'?'.lab-actions .primary, .sim-actions .primary':
    '#workpad .result '+(chapter?'.options':'.sharing')+' button:nth-of-type('+(option+1)+')';
  function locate(){
    if(selector==='editor'){
      const editor=editorTarget();
      return editor?.getClientRects().length?editor:undefined;
    }
    return [...document.querySelectorAll<HTMLElement>(selector)].find(el=>el.getClientRects().length>0);
  }
  useEffect(()=>{
    // A data attribute leaves each control's semantics and focus order intact.
    if(task.done)return;
    const control=locate();
    if(!control)return;
    control.dataset.tourTarget='true';
    return ()=>{delete control.dataset.tourTarget;};
  });
  // Shell mounts a fresh GuidedTour for each stage. Claim focus once. Never
  // queue a second move that could pull focus off the learner's next action.
  useLayoutEffect(()=>{
    const element=message.current;
    element?.focus({preventScroll:true});
    element?.scrollIntoView({block:'nearest'});
    const shortcut=(event:KeyboardEvent)=>{
      if(event.key!=='F2'||!event.shiftKey||event.altKey||event.ctrlKey||event.metaKey||event.isComposing||
         document.querySelector('dialog[open]'))return;
      event.preventDefault();
      event.stopPropagation();
      const primary=element?.parentElement?.querySelector<HTMLButtonElement>('.tour-choices .primary');
      primary?.focus({preventScroll:true});
      primary?.scrollIntoView({block:'nearest'});
    };
    document.addEventListener('keydown',shortcut,true);
    return ()=>document.removeEventListener('keydown',shortcut,true);
  },[]);
  function reveal(element:HTMLElement){
    element.focus({preventScroll:true});
    element.scrollIntoView({block:'center',inline:'nearest'});
  }
  function find(){
    const target=locate();
    if(!target || (tour.stage==='Sources'&&current.selectedId!==tour.anchor) ||
       (tour.stage==='Check'&&current.lessonId!==tour.lesson)){
      restorePanels();
      for(const action of tourView(atlas,tour))dispatch(action);
      focusNextFrame(()=>{
        const element=locate();
        if(element)reveal(element);
      });
    }else reveal(target);
  }
  function leave(restore:boolean){
    if(restore){
      restorePanels();
      dispatch({type:'history',context:tour.origin});
    }else dispatch({type:'pause'});
    change(null);
    focusNextFrame(()=>document.getElementById('workbench-content')?.focus({preventScroll:true}));
  }
  function move(index:number) {
    const stage=stages[index];
    if(!stage)return;
    restorePanels();
    const next={...tour,stage};
    change(next);
    for(const action of tourView(atlas,next))dispatch(action);
  }
  return <section className="workbench-tour" aria-label="Workbench tour" aria-keyshortcuts="Shift+F2" data-stage={tour.stage} data-achieved={task.done}>
    <div className="tour-steps">
      <span>Tour · {step+1} / {stages.length}</span>
      <ol aria-label="Tour stages">
        {stages.map((name,index)=><li key={name} aria-current={index===step?'step':undefined} data-past={index<step}>
          <span className="sr">{name}</span></li>)}
      </ol>
      <kbd>Shift + F2</kbd>
    </div>
    <div className="tour-copy" role="status" tabIndex={-1} ref={message}>
      <strong>{task.done&&<Icon name="check" size={15}/>}<span className="tour-number">{step+1}/{stages.length} · </span>{tour.stage} · {atlas.label}</strong>
      <span>{task.done?task.feedback:task.instruction}</span>
    </div>
    <div className="tour-choices">
      {step>0&&<button type="button" aria-label="Previous tour step" title="Previous step" onClick={()=>move(step-1)}><Icon name="back" size={16}/></button>}
      {!task.done&&<button type="button" className="primary" onClick={find}>
        <Icon name="search" size={15}/>{task.control}</button>}
      <button type="button" className={task.done?'primary':'text-link'} onClick={()=>final?leave(false):move(step+1)}>
        {final?'Finish':task.done?'Continue':'Skip'}{!final&&<Icon name="next" size={14}/>}
      </button>
      <button type="button" aria-label="Return to starting view" title="Return to starting view, keeping edits and progress" onClick={()=>leave(true)}>
        <Icon name="turn" size={16}/><span>Return</span></button>
      <button type="button" aria-label="Close tour" title="Stay here and close the tour" onClick={()=>leave(false)}><Icon name="close" size={16}/></button>
    </div>
  </section>;
}
