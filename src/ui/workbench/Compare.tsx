import { focusNextFrame } from './focus';
import { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { compareExamples, type Fragment } from '../../application/comparison.ts';
import { readGuide, highlightArgument } from '../../application/code-guide.ts';
import { Arguments } from './Arguments';
import { languageGuide, marked } from './Fragments';
import { fileGuide } from '../../domain/content/file-open.ts';
import { Dialog } from './Controls';
import { Icon } from './Icon';
import { useBench } from './session';

function Listing({fragment,note}:{fragment:Fragment;note:string}) {
  const code=useRef<HTMLPreElement>(null);
  const selected=fragment.marks.find(mark=>mark.role==='argument')?.start;
  useLayoutEffect(()=>{
    const pre=code.current;
    const target=pre?.querySelector<HTMLElement>(selected===undefined?'[data-mark=call]':'[data-mark=argument]');
    if(pre&&target&&pre.scrollHeight>pre.clientHeight){
      const y=target.getBoundingClientRect().top-pre.getBoundingClientRect().top;
      pre.scrollTop+=y-(pre.clientHeight-target.offsetHeight)/2;
    }
  },[selected]);
  return <section>
    <div className="bar"><h3>{fragment.example.title}</h3><small>{note}</small></div>
    {/* biome-ignore lint/a11y/noNoninteractiveTabindex: a long draft can scroll independently */}
    <pre ref={code} tabIndex={0}><code>{marked(fragment)}</code></pre>
    <p>{languageGuide(fragment)}</p>
  </section>;
}

function Compare({close,otherId}:{close():void;otherId:string}){
  const {atlas,current,state,dispatch}=useBench();
  const source=atlas.example(current.exampleId);
  const others=atlas.records.languageExamples.filter(ex=>ex.id!==source.id);
  const [id,choose]=useState(others.find(ex=>ex.id===otherId)?.id
    ?? others.find(ex=>ex.language===(source.language==='python'?'c':'python'))?.id??others[0]?.id??'');
  const pair=compareExamples(atlas,state,id);
  const [part,point]=useState(-1);
  const a=pair&&readGuide(atlas,source,pair.original.text);
  const b=pair&&readGuide(atlas,pair.other.example,pair.other.text);
  const lab=atlas.chapter?.lab;
  const contract=lab?.guide??fileGuide;
  const step=atlas.events.findIndex(item=>item.componentId===atlas.labAnchor);
  function openEditor() {
    close();
    dispatch({type:'pane',pane:'simulation'});
    focusNextFrame(()=>document.querySelector<HTMLElement>('.editor-tabs [aria-selected="true"]')?.focus());
  }
  return <Dialog title="Compare languages" close={close}>
    <div className="comparison">
      <div className="compare-title">
        <div><small>{lab?.helper?'Teaching helper':'Teaching fragment'} · {atlas.label}</small><h3>{atlas.call}</h3></div>
        <label>Compare {source.title} with
          <select value={id} onChange={event=>choose(event.target.value)}>
            {others.map(item=><option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>
      </div>
      {!pair ? <div role="alert">
        <p>This draft cannot be mapped to another language. Use Validate to locate the issue. Your edits are still in the editor.</p>
        <button type="button" onClick={openEditor}>Return to editor</button>
      </div> : <>
        <p>{contract.input}</p>
        <div className="compare-key">
          {part<0?<span><mark data-mark="input">Input</mark> Editable value</span>:
            <span><mark data-mark="argument">Argument {part+1}</mark> Selected</span>}
          <span><mark data-mark="call">Call</mark> Operation</span>
        </div>
        <div className="listings">
          <Listing fragment={a?highlightArgument(a,part).fragment:pair.original} note="Current editor"/>
          <Listing key={id} fragment={b?highlightArgument(b,part).fragment:pair.other} note="Same inputs"/>
        </div>
        {a&&b&&a.signature&&<Arguments reading={a} second={b} index={part} choose={point}/>}
        <h3>Interpret the result</h3>
        <p>{contract.result}</p>
        <div className="actions">
          <button type="button" className="primary" onClick={()=>{
            dispatch({type:'language',id,replace:false});
            openEditor();
          }}><Icon name="code" size={15}/>Edit in {pair.other.example.title}</button>
          {step>=0&&<button type="button" onClick={()=>{close();dispatch({type:'step',index:step,reveal:true});}}>
            <Icon name="trace" size={15}/>Trace this call</button>}
          <button type="button" className="text-link" onClick={()=>{close();dispatch({type:'select',id:source.id,sources:true});}}>
            <Icon name="book" size={15}/>API evidence</button>
        </div>
      </>}
      <small>Simulation only. Setup, bindings and cleanup may be omitted. No code runs or reaches Windows.</small>
    </div>
  </Dialog>;
}

export function CompareButton({labelled=false,otherId=''}:{labelled?:boolean;otherId?:string}){
  const [open,show]=useState(false);
  const {dispatch}=useBench();
  const launch=useRef<HTMLButtonElement>(null);
  const host=launch.current?.closest('.shell');
  return <>
    <button type="button" ref={launch} className="compare-button" aria-label="Compare languages" title="Compare languages" aria-haspopup="dialog"
      onClick={e=>{e.currentTarget.focus({preventScroll:true});dispatch({type:'pause'});show(true);}}>
      <Icon name="swap" size={17}/>{labelled&&'Compare languages'}
    </button>
    {open && host && createPortal(<Compare close={()=>show(false)} otherId={otherId}/>,host)}
  </>;
}
