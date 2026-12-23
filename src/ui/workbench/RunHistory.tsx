import { useMemo, useState } from 'react';
import { trial } from '../../application/experiment.ts';
import { capacity, replay, type RunInputs } from '../../application/run-history.ts';
import { focusAfterOpen, focusNextFrame } from './focus';
import { Icon } from './Icon';
import { Outcome } from './Outcome';
import { useBench } from './session';
import '../styles/run-history.css';

type Options={close():void;compare(inputs:RunInputs):void};

export default function RunHistory({close,compare}:Options){
  const {atlas,current,state,dispatch}=useBench();
  const [confirm,ask]=useState(false);
  const example=atlas.example(current.exampleId);
  const lab=atlas.chapter?.lab;
  const calc=lab?.calculation;
  const factor=calc&&'factor'in calc?calc.factor:undefined;
  const list=state.runs[atlas.workflow.id];
  const rows=useMemo(()=>(list??[]).map(row=>{
    const result=replay(atlas,example.id,state.draft,row);
    // For a damaged or full draft only show the standalone sample result.
    const preview=result??replay(atlas,example.id,atlas.examples[example.id]??'',row);
    return {row,preview,result};
  }),[list,atlas,example.id,state.draft]);
  const draft=trial(atlas,example,state.draft);
  function output(){
    close();
    focusNextFrame(()=>{
      const target=document.querySelector<HTMLElement>('#workpad .model-readout,#workpad .result')
        ??document.querySelector<HTMLElement>('#workpad .model-controls button');
      target?.focus({preventScroll:true});
      target?.scrollIntoView({block:'nearest'});
    });
  }
  return <div className="run-history">
    <div className="run-history-top"><div>
      <h3>{atlas.call}</h3>
      <p>{lab?'Compare the last '+capacity+' distinct inputs for this topic.':'Compare the sharing modes you tried. File names stay out of this list.'} This list clears on reload.</p>
    </div>
      {confirm?<div className="history-confirm">
        <p>Clear these inputs? Your draft and current result stay here.</p>
        <div className="actions">
          <button type="button" onClick={()=>ask(false)}>Cancel</button>
          <button type="button" className="danger" onClick={()=>{
            dispatch({type:'forget-runs'});
            output();
          }}>Clear history</button>
        </div>
      </div>:<button type="button" onClick={()=>ask(true)}><Icon name="reset" size={14}/>Clear list</button>}
    </div>
    {draft?<div className="history-baseline">
      <span><Icon name="code" size={17}/>Current {example.title} draft</span>
      <code>{lab?.parameter??'Sharing'} · {lab?draft.value:draft.label}
        {factor&&<> · {factor.name} · {draft.factor}</>}</code>
    </div>:<p role="alert" className="warning">Fix the draft to compare or reuse an input. Earlier values are shown with the starter example.</p>}
    <p>{lab?'Reuse replaces only the modeled inputs in your current language.':'Reuse changes sharing and keeps the file name in your draft.'} Compare opens an animation with your draft as A.</p>
    <ol aria-label="Recent simulations">
      {rows.map(({row,preview,result},index)=>{
        if(!preview)return null;
        const currentInput=draft?.value===row.value && draft.factor===row.factor;
        const node=atlas.node(preview.focus);
        const inputs=[lab?row.value:preview.label,row.factor].filter(Boolean).join(' · ');
        return <li key={inputs} data-current={currentInput}>
          <div className="history-input">
            <small>{index===0?'Latest':'#'+(rows.length-index)}{currentInput&&' · Matches draft'}</small>
            <b>{lab?row.value:preview.label}</b>
            {lab&&row.value!==preview.label&&<span>{preview.label}</span>}
            {factor&&<span>{factor.name} · <b>{row.factor}</b></span>}
            <small>{row.exampleIds.map(id=>atlas.example(id).title).join(' · ')}</small>
          </div>
          <div className="history-detail">
            <Outcome status={preview.status}/>
            <code>{preview.output}</code>
            <details><summary>Why this result?</summary><p>{preview.explanation}</p></details>
            <button type="button" className="text-link" onClick={()=>{
              close();
              dispatch({type:'select',id:node.id});
              focusAfterOpen('context');
            }}><Icon name="cube" size={15}/>Inspect {node.shortTitle}<Icon name="next" size={14}/></button>
          </div>
          <div className="history-controls">
            <button type="button" aria-label={'Compare '+inputs+' with draft'} disabled={!result||currentInput}
              onClick={()=>compare(row)}><Icon name="play" size={14}/>Compare</button>
            <button type="button" aria-label={'Reuse '+inputs+' in '+example.title} className="primary" disabled={!result}
              onClick={()=>{dispatch({type:'replay',index});output();}}><Icon name="returning" size={14}/>Reuse</button>
            {!result&&draft&&<small className="warning">Shorten the draft to fit this input.</small>}
          </div>
        </li>;
      })}
    </ol>
  </div>;
}
