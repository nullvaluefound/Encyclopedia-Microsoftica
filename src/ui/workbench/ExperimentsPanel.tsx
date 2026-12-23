import { focusNextFrame } from './focus';
import {lazy,useMemo,useRef,useState} from 'react';
import {readLab} from '../../domain/simulation/recognizer.ts';
import {Enhancement} from './Controls';
import {experiments,experimentNames,symbols,type Experiment} from './ExperimentButton';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/experiments.css';

const PenLab=lazy(()=>import('./PenLab'));
const WindowExperiment=lazy(()=>import('./WindowExperiment'));
const ReadRace=lazy(()=>import('./ReadRace'));
const VirtualPages=lazy(()=>import('./VirtualPages'));
const CpuLab=lazy(()=>import('./CpuLab'));

export default function ExperimentsPanel({initial,close}:{initial:Experiment;close():void}){
  const {atlas,current,state}=useBench();
  const [active,pick]=useState(initial);
  const heading=useRef<HTMLHeadingElement>(null);
  const lab=atlas.chapter?.lab;
  const topic=atlas.chapter?.id;
  const language=atlas.example(current.exampleId).language;
  const input=useMemo(()=>{
    if(!lab||!topic||!experiments[active].topics.includes(topic))return null;
    const result=readLab(lab,language,state.draft);
    return result.ok?{topic,value:result.ir.argument,factor:result.ir.factor}:null;
  },[topic,lab,language,active,state.draft]);
  const props={input,close};
  return <div className="experiments">
    <div className="exp-header">
      {experimentNames.length>1&&<select aria-label="Experiment" title="Changing experiments resets the current sequence" value={active} onChange={e=>{
        pick(e.target.value as Experiment);
        focusNextFrame(()=>heading.current?.focus());
      }}>
        {experimentNames.map(key=><option key={key} value={key}>{experiments[key].title}</option>)}
      </select>}
      <h3 ref={heading} tabIndex={-1}><Icon name={symbols[active]} size={18}/>{experiments[active].question}</h3>
      <small>Simulation only · No code runs. Changing experiments resets the sequence.</small>
    </div>
    <Enhancement key={active} loading={<p role="status">Loading the experiment…</p>}
      fallback={<p role="alert">The experiment could not load. You can still use the topic map and code editor.</p>}>
      {active==='pen'&&<PenLab/>}
      {active==='messages'&&<WindowExperiment close={close}/>}
      {active==='io'&&<ReadRace {...props}/>}
      {active==='memory'&&<VirtualPages {...props}/>}
      {active==='cpu'&&<CpuLab {...props}/>}
    </Enhancement>
  </div>;
}
