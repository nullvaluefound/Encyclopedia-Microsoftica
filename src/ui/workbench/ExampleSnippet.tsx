import { useContext, useMemo } from 'react';
import { readGuide, type GuideField } from '../../application/code-guide.ts';
import { switchText } from '../../application/workbench.ts';
import type { Example } from '../../domain/atlas.ts';
import { useBench } from './session';
import { marked } from './Fragments';
import { StepTarget } from './StepButton';
import { focusAfterOpen } from './focus';

export function ExampleSnippet({example}:{example:Example}) {
  const {atlas,state,current,dispatch}=useBench();
  const target=useContext(StepTarget);
  const same=example.id===current.exampleId;
  // Map a preview with exactly the conversion used when the learner opens
  // the editor. Keep an incompatible draft intact until explicit confirmation.
  const {body,reading,starter}=useMemo(()=>{
    const moved=same?undefined:switchText(atlas,state,example.id);
    const translated=moved?.ok&&moved.value;
    const starter=!same&&!translated;
    const body=same?state.draft:translated||atlas.examples[example.id]||'';
    return {body,starter,reading:readGuide(atlas,example,body)};
  },[atlas,state,example,same]);
  function edit(field:GuideField) {
    if(starter)return;
    const range={...field.range};
    if(!same)dispatch({type:'language',id:example.id,replace:false});
    if(same&&target.current)target.current(range);
    else target.pending={exampleId:example.id,range};
    dispatch({type:'pane',pane:'simulation'});
    focusAfterOpen('editor');
  }
  const editor=atlas.example(current.exampleId).title;
  return <div className="example-snippet">
    {starter?<small>Starter only. Your {editor} draft cannot be translated. Open the simulator to review replacement.</small>:
      !same&&<small>Mapped from your {editor} editor. Selecting code switches to {example.title}.</small>}
    {!reading&&<small>Your draft · Use Validate in the simulator to check this form.</small>}
    <pre><code>{reading?marked(reading.fragment):body}</code></pre>
    {reading&&!starter&&<fieldset className="actions" aria-label="Jump to code in the editor">
      {[reading.call,reading.input,reading.secondary].map((field,i)=>field&&
        <button type="button" key={field.range.start} data-jump={i===0?'call':'input'}
          aria-label={'Select '+field.name+' in the '+example.title+' editor, line '+field.range.line}
          title={'Select '+field.code+' in the '+example.title+' editor'} onClick={()=>edit(field)}>
          <span>{i===0?'Call':field.name}</span>
          <small>Ln {field.range.line}</small>
        </button>)}
    </fieldset>}
  </div>;
}
