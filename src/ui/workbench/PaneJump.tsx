import {useLayoutEffect,useRef} from 'react';
import {title} from '../../domain/atlas.ts';
import {Dialog} from './Controls';
import {editorTarget,focusNextFrame,initialDialogFocus} from './focus';
import {Icon,type Glyph} from './Icon';
import {useBench} from './session';
import '../styles/pane-jump.css';

const targets=[
  ['map','Map','layers'],['dossier','Dossier','inspector'],
  ['editor','Code editor','code'],['trace','Trace','trace'],
  ['sources','Sources','source'],['output','Output','terminal'],
  ['article','Article','book'],['lesson','Lesson','lab'],
] as const satisfies readonly (readonly [string,string,Glyph])[];
export type Jump=typeof targets[number][0];

// Give the newly mounted control focus during the same commit. This runs
// after the outgoing dialog returns focus to its opener. A delayed callback
// here would pull focus back from the next key or pointer action.
export function focusJump(target:Jump){
  const selectors={
    map:'#architecture-workspace .atlas-toolbar .button-tabs [aria-pressed=true]',
    dossier:'#dossier-title',
    editor:'#workpad [data-action=simulation]',
    trace:'#workpad .timeline [aria-current=step]',
    sources:'#study-inspector [role=tab][aria-selected=true]',
    output:'#workpad .result',
    article:'#article .read-place select',
    lesson:'#learning-preview .roadmap [aria-current=step]',
  };
  const editor=target==='editor'&&editorTarget();
  const node=editor||document.querySelector<HTMLElement>(selectors[target]);
  const focus=node?.getClientRects().length?node:document.getElementById('workbench-content');
  if(!focus)return;
  if(target==='output')focus.scrollTop=0;
  focus.focus({preventScroll:true});
  focus.scrollIntoView({block:focus.offsetHeight>window.innerHeight/2?'start':'center',inline:'nearest'});
  // WebKit can center the last output line after the new editor mounts.
  // Keep the beginning of the result readable on a short phone screen.
  if(target==='output')focusNextFrame(()=>{
    if(document.activeElement!==focus||document.querySelector('dialog[open]'))return;
    if(!matchMedia('(width < 1199.5px)').matches)return;
    const strip=document.querySelector<HTMLElement>('.context-strip');
    const inset=strip&&getComputedStyle(strip).position==='sticky'?strip.offsetHeight:0;
    const y=focus.getBoundingClientRect().top-inset-6;
    if(y<0||y>innerHeight-inset-58)window.scrollBy({top:y,behavior:'instant'});
  });
}

export function PaneJump({choose,close}:{choose:(target:Jump)=>void;close:()=>void}){
  const {atlas,current,active}=useBench();
  const list=useRef<HTMLDivElement>(null);
  const selected=title(atlas.get(current.selectedId));
  const details:Record<Jump,string>={
    map:atlas.label,dossier:selected,editor:atlas.example(current.exampleId).title+' · '+atlas.call,
    trace:'Step '+(active+1)+' of '+atlas.events.length,sources:selected,output:atlas.call,
    article:atlas.workflow.title,lesson:'Check '+(atlas.records.learningSteps.findIndex(item=>item.id===current.lessonId)+1)
      +' of '+atlas.records.learningSteps.length,
  };
  useLayoutEffect(()=>{
    const scope=list.current;
    const parent=scope?.closest('dialog');
    if(!parent||!scope)return;
    const buttons=[...scope.querySelectorAll('button')];
    const move=(event:KeyboardEvent)=>{
      if(event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
      const number=/^[1-8]$/.test(event.key)?Number(event.key)-1:-1;
      if(number>=0){
        event.preventDefault();
        if(!event.repeat)buttons[number]?.click();
        return;
      }
      const index=buttons.findIndex(button=>button===document.activeElement);
      const columns=buttons[0]?.offsetTop===buttons[1]?.offsetTop?2:1;
      const by:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-columns,ArrowDown:columns};
      if(!Object.hasOwn(by,event.key)&&event.key!=='Home'&&event.key!=='End')return;
      event.preventDefault();
      const next=event.key==='Home'?0:event.key==='End'?buttons.length-1:index<0?0:
        (index+(by[event.key]??0)+buttons.length)%buttons.length;
      buttons[next]?.focus();
    };
    parent.addEventListener('keydown',move);
    const cancel=initialDialogFocus(scope,()=>buttons[0]?.focus());
    return ()=>{cancel();parent.removeEventListener('keydown',move);};
  },[]);
  return <Dialog title="Jump to pane" close={close}>
    <div className="jump-panel">
      <p>Choose a pane or press its number. <kbd>Alt J</kbd> opens this menu.</p>
      <div className="jump-grid" ref={list}>
        {targets.map(([id,label,icon],index)=>
          <button type="button" key={id} data-jump={id} aria-label={label} aria-keyshortcuts={String(index+1)}
            aria-describedby={'jump-'+id} onClick={()=>choose(id)}>
            <Icon name={icon} size={19}/>
            <span><b>{label}</b><small id={'jump-'+id}>{details[id]}</small></span>
            <kbd>{index+1}</kbd>
          </button>)}
      </div>
    </div>
  </Dialog>;
}
