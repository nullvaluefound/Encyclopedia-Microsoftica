import { createContext, useContext } from 'react';
import type { Language } from '../../domain/simulation/recognizer.ts';
import type { Operation } from '../../domain/content/catalog-schema.ts';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export type ProgramTarget={id:string|undefined;op:Operation|undefined;language?:Language|undefined};
export const Programs = createContext<((topicId?:string,op?:Operation,language?:Language)=>void)|undefined>(undefined);

export function ProgramLinks({id}:{id:string}){
  const {atlas,state}=useBench();
  const launch=useContext(Programs);
  if(!launch)return null;
  const matches=atlas.directory.catalog?.programs.flatMap(program=>{
    const calls=program.calls.filter(call=>'component.'+call.component===id);
    return calls.length?[{program,calls}]:[];
  });
  if(!matches?.length)return null;
  return <section className="program-links" aria-label="Programs using this component">
    <h3>Try in a multi-call lab</h3>
    {matches.map(({program,calls})=><div key={program.id}>
      <small>{program.title}{state.study.programGoals?.['workflow.'+program.id]?' · Goal met':''}</small>
      <div>{calls.map(call=><button key={call.op} type="button" aria-haspopup="dialog"
        data-operation={call.op} onClick={dialogOpener(()=>launch(program.id,call.op))}
        aria-label={call.name+' · '+call.label+' · '+program.title}>
        <Icon name="code" size={15}/>
        <span>{call.name}{calls.length>1&&<small>{call.label}</small>}</span>
        <Icon name="next" size={15}/>
      </button>)}</div>
    </div>)}
  </section>;
}

export function ProgramButton({current=false}:{current?:boolean}){
  const {atlas,state}=useBench();
  const launch=useContext(Programs);
  const labs=atlas.directory.catalog?.programs;
  if(!launch||!labs?.length)return null;
  const lab=labs.find(item=>item.id===atlas.chapter?.id);
  if(current&&!lab)return null;
  const count=Object.keys(state.study.programGoals??{}).length;
  return <button type="button" className={current?'program-open text-link':'program-open program-entry'}
    onClick={dialogOpener(launch)} aria-haspopup="dialog" title={current?lab?.title:undefined}
    aria-label={current?'Multi-call lab · '+lab?.title:undefined}>
    <Icon name="sequence" size={current?16:22}/>
    {current?<span>Multi-call lab<span className="lab-expand"> · {lab?.title}</span></span>:<span><b>Multi-call labs</b>
      <small>Write a sequence and step through each change · {count} of {labs.length} goals met</small></span>}
    <Icon name="next" size={16}/>
  </button>;
}
