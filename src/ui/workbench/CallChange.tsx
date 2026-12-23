import {useState} from 'react';
import type {Program} from '../../domain/content/catalog-schema.ts';
import type {Language} from '../../domain/simulation/recognizer.ts';
import {previewCall,previewNote,type Placement,type Command} from '../../application/program-assist.ts';
import {Dialog} from './Controls';
import {Icon} from './Icon';
import {ProgramScene} from './ProgramScene';

export type PendingCall={call:Command;values:number[];mode:Placement};
type Props={
  program:Program;initial:PendingCall;text:string;selected:number;language:Language;
  change(proposal:{text:string;line:number}):void;close():void;
};

export function CallChange({program,initial,text,selected,language,change,close}:Props){
  const [form,pick]=useState(initial);
  const {call,values,mode}=form;
  const {proposal,code,result,frame,ending}=previewCall(program,language,text,selected,mode,call,values);
  const unchanged=proposal.text===text;
  return <Dialog title="Preview a call" close={close}>
    <div className="call-change">
      <div className="call-form">
        <label>Placement<select value={mode} onChange={e=>pick({...form,mode:e.currentTarget.value as Placement})}>
          <option value="replace">Replace line {selected}</option>
          <option value="before">Before line {selected}</option>
          <option value="append">Append at end</option>
        </select></label>
        <label>Windows call<select value={call.op} onChange={e=>{
          const chosen=program.calls.find(item=>item.op===e.currentTarget.value);
          if(chosen)pick({mode,call:chosen,values:chosen===initial.call?initial.values:chosen.fields.map(field=>field.value)});
        }}>
          {program.calls.map(item=><option key={item.op} value={item.op}>{item.label} · {item.name}</option>)}
        </select></label>
        {call.fields.map(({name,min,max},i)=><label key={name}>{name}
          <select value={values[i]} onChange={e=>{
            const next=values.slice();next[i]=Number(e.currentTarget.value);
            pick({...form,values:next});
          }}>
            {Array.from({length:max-min+1},(_,at)=>min+at).map(n=><option key={n} value={n}>{n}</option>)}
          </select>
        </label>)}
      </div>
      <p>{call.guidance}</p>
      <div className="proposal-code"><b>{proposal.line}</b><code>{code}</code></div>
      <div className="call-feedback" role="status" aria-atomic="true">
        {!result.ok?<><b>Line {result.error.line} · {result.error.message}</b><p>{result.error.action}</p></>:
          !frame?<><b>Line {proposal.line} cannot run yet</b><p>The sequence stops on line {ending?.range.line}. {ending?.note}</p></>:
            <><b data-kind={frame.kind}>{frame.answer}</b><p>{frame.note}</p>
              <small>{previewNote(frame,ending)}</small></>}
      </div>
      {frame&&<ProgramScene id={program.model} frame={frame} initial={frame.before}/>}
      <div className="call-apply">
        <button type="button" className="primary" onClick={()=>change(proposal)}
          disabled={unchanged||!result.ok||!frame||frame.kind==='stopped'}><Icon name="check" size={16}/>Apply to editor</button>
        <button type="button" onClick={close}>Cancel</button>
        <small>{unchanged?'This call already matches the line.':'Preview only · no goal credit or draft changes.'}</small>
      </div>
    </div>
  </Dialog>;
}
