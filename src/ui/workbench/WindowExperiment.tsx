import {useContext,useMemo} from 'react';
import {listing,runProgram} from '../../domain/simulation/program.ts';
import {visibleSnapshot} from '../../domain/simulation/window-loop.ts';
import {Programs} from './ProgramButton';
import {dialogOpener,focusAfterOpen} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';
import WindowLoop from './WindowLoop';

export default function WindowExperiment({close}:{close():void}){
  const {atlas,state,current,dispatch}=useBench();
  const programs=useContext(Programs);
  const program=atlas.directory.catalog?.programs.find(entry=>entry.model==='viewLife');
  const draft=program&&state.programDrafts[program.id];
  const language=draft?.language??atlas.example(current.exampleId).language;
  const setup=useMemo(()=>{
    if(!program)return;
    function render(source:string){
      if(!program)return;
      const run=runProgram(program,language,source,atlas.directory.digest);
      return run.ok?visibleSnapshot(run.timeline,-1):undefined;
    }
    const custom=draft&&render(draft.text);
    const snapshot=custom??render(listing(program,language,program.starter));
    if(!snapshot)return;
    return {snapshot:{...snapshot,which:custom?snapshot.which:'Starter' as const},fallback:draft&&!custom};
  },[atlas.directory.digest,program,language,draft]);
  if(!program||!setup||!programs)return <p role="alert">Window setup unavailable. Try the other experiments.</p>;
  return <>
    {setup.fallback&&<p className="warning">Your current program has no visible window to preview. This experiment uses the starter. Your draft stays in the lab.</p>}
    <WindowLoop language={language} sample={setup.snapshot} choose={id=>programs(id)}
      launch={launch=><button type="button" onClick={dialogOpener(()=>programs(program.id,undefined,launch))}>
        <Icon name="code" size={16}/>Open window program</button>}
      inspect={(topic,id)=>{
        close();dispatch({type:'topic',id:'workflow.'+topic,selectedId:'component.'+id,pane:'context'});
        focusAfterOpen('context');
      }}/>
  </>;
}
