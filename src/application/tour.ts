import type { Atlas } from '../domain/atlas.ts';
import { progress, type Context } from '../domain/learning.ts';
import { readLab, recognize } from '../domain/simulation/recognizer.ts';
import type { Intent, State } from './workbench.ts';

export const stages=['Map','Sources','Trace','Code','Check'] as const;
export type Stage=typeof stages[number];

export interface Tour {
  origin:Context;
  topic:string;
  target:string;
  stage:Stage;
  anchor:string;
  lesson:string;
  startStep:number;
  generation:number;
}

export function startTour(atlas:Atlas,state:State):Tour {
  const origin=state.study.context;
  const {language}=atlas.example(origin.exampleId);
  const lab=atlas.chapter?.lab;
  const reading=lab?readLab(lab,language,state.draft):recognize(language,state.draft);
  const input=reading.ok?('ir' in reading?reading.ir.argument:reading.value.share):null;
  const task=atlas.directory.catalog?.practice[atlas.workflow.id.slice(9)];
  const preferred=task?.answer;
  const target=lab?lab.options.find(option=>option.value===preferred&&option.value!==input)
    ??[...lab.options].reverse().find(option=>option.value!==input):undefined;
  const lesson=progress(atlas,state.study).next??atlas.entry;
  const at=atlas.events.findIndex(item=>item.componentId===atlas.labAnchor);
  return {origin,topic:atlas.workflow.id,stage:'Map',generation:state.generation,
    anchor:atlas.labAnchor,lesson:lesson.id,startStep:Math.max(0,at-1),
    target:target?.value??(input==='none'?'read':'none')};
}

export function tourView(atlas:Atlas,tour:Tour):Intent[] {
  const map:Intent={type:'topic',id:tour.topic,selectedId:atlas.workflow.id,pane:'architecture'};
  switch(tour.stage) {
    case 'Map':return [map];
    case 'Sources':return [{type:'select',id:tour.anchor}];
    case 'Trace':return [{type:'view',projection:atlas.hasSequence?'sequence':'layer'},
      {type:'step',index:tour.startStep,reveal:true}];
    case 'Code':return [{type:'topic',id:tour.topic,selectedId:tour.anchor,pane:'simulation'}];
    case 'Check':return [{type:'lesson',id:tour.lesson}];
  }
}

export function tourTask(atlas:Atlas,state:State,tour:Tour) {
  const current=state.study.context;
  const node=atlas.node(tour.anchor);
  const lab=atlas.chapter?.lab;
  const label=lab?.options.find(option=>option.value===tour.target)?.label??
    (tour.target==='read'?'Share read':'Exclusive');
  const active=atlas.workflow.eventIds.indexOf(current.traceId);
  switch(tour.stage) {
    case 'Map':return {
      done:current.selectedId===tour.anchor,
      instruction:'Select '+node.shortTitle+' on the map. Read its role in the dossier.',
      feedback:'The selection and dossier now refer to '+node.title+'.',
      control:'Find component',
    };
    case 'Sources':return {
      done:current.tab==='Sources'&&current.selectedId===tour.anchor,
      instruction:'Open Sources for '+node.shortTitle+'. Check the scope and publication behind the explanation.',
      feedback:'Each source includes a locator for the relevant section.',
      control:'Find Sources',
    };
    case 'Trace':return {
      done:current.lower==='trace'&&active>tour.startStep,
      instruction:'Choose Next on the trace. Follow the active step from one component to another.',
      feedback:'Step '+(active+1)+' · '+atlas.event(current.traceId).title+'. The trace follows a reference example.',
      control:'Find Next',
    };
    case 'Code':{
      const result=state.labResult?.outcome;
      const file=state.simulation?.outcome;
      const input=lab?readLab(lab,atlas.example(current.exampleId).language,state.draft):
        recognize(atlas.example(current.exampleId).language,state.draft);
      const chosen=input.ok&&('ir'in input?input.ir.argument:input.value.share)===tour.target;
      const done=!!(result||file)&&chosen;
      const instruction=!input.ok?'Your draft has an unsupported edit. Validate the text to fix it, or skip this step.':
        chosen?'Choose '+(lab?'Simulate':'Simulate file open')+' to see the result. The simulator reads the example without running code.':
          'Choose “'+label+'” in the output panel and look for the change in the editor.';
      return {done,instruction,feedback:result?.output??('Second reader · '+file?.compatibleReader),
        control:!input.ok?'Find editor':chosen?'Find Simulate':'Find input'};
    }
    case 'Check':{
      const attempt=state.study.attempts[tour.lesson];
      return {
        done:!!attempt?.demonstrated,
        instruction:attempt?'Read the explanation. Choose Retry to try the check again.':
          'Choose an answer and check it. Correct answers count toward your learning progress.',
        feedback:'This check has earned credit. You can retry it without losing credit.',
        control:'Find question',
      };
    }
  }
}
