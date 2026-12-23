import { useEffect, useState, type ComponentType, type FocusEvent } from 'react';
import type { EditorProps } from '../../application/ports.ts';
import { Enhancement } from './Controls';
import { useBench } from './session';

// Treat the loading textarea as a real editor. Replacing a focused field
// loses its selection, native undo history and any composition in progress.
// Let a learner who started there finish (or explicitly switch modes).
export function useEditorSlot(){
  const {editor,state,dispatch}=useBench();
  const [source,resolve]=useState(()=>editor.current());
  const [started,keep]=useState(false);
  const preferred=!!state.study.preferences?.plainEditor;
  const plain=preferred||started;
  useEffect(()=>{
    if(preferred||source!==undefined)return;
    let current=true;
    void editor.load().then(module=>{if(current)resolve(module);});
    return ()=>{current=false;};
  },[editor,preferred,source]);
  function hold(event:FocusEvent<HTMLDivElement>){
    if(!preferred&&source===undefined&&event.target instanceof HTMLTextAreaElement)keep(true);
  }
  function toggle(){
    keep(false);
    dispatch({type:'preferences',changes:{plainEditor:!plain}});
  }
  return {plain,toggle,hold,source};
}

export function EditorSlot({slot,options,Basic,program=false}:{
  slot:ReturnType<typeof useEditorSlot>;options:EditorProps;Basic:ComponentType<EditorProps>;program?:boolean;
}){
  const {plain,source}=slot;
  const basic=<Basic {...options}/>;
  const fallback=<>
    {!program&&<p>Enhanced editor unavailable. Continue in plain text.</p>}
    {basic}
  </>;
  if(plain||source===undefined)return basic;
  if(!source)return fallback;
  const Editor=source.default;
  return <Enhancement loading={basic} fallback={fallback}>
    <Editor {...options} key={options.language}/>
  </Enhancement>;
}
