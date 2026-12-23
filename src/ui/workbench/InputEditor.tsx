import { useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { inputPlan, proposeEdit, repairHint, type EditField } from '../../application/input-edit.ts';
import type { Range } from '../../domain/simulation/recognizer.ts';
import { Dialog } from './Controls';
import { dialogOpener, focusAfterOpen } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

type Move = (range:Range)=>void;
type Submit = (range:Range,draft:string,run:boolean)=>void;

function EditPreview({source,field,literal}:{source:string;field:EditField;literal:string}){
  const {start,end,line}=field.range;
  const before=source.slice(0,start).split(/\r\n?|\n/).at(-1)??'';
  const after=source.slice(end).split(/\r\n?|\n/)[0]??'';
  return <div className="edit-preview">
    {['Current','Proposed'].map((label,i)=><div key={label}>
      <span>{label} · {line}</span>
      <code>{before.length>64?'…'+before.slice(-64):before}<mark>
        {(i?literal:field.original)||'∅'}
      </mark>{after.length>64?after.slice(0,64)+'…':after}</code>
    </div>)}
  </div>;
}

function InputForm({field,submit,close}:{field:EditField;submit:Submit;close:()=>void}){
  const {atlas,current,state}=useBench();
  const lang=atlas.example(current.exampleId).language;
  const lab=atlas.chapter?.lab;
  const {name,choices,id,bounds}=field;
  const [literal,write]=useState(field.suggested);
  const proposed=proposeEdit(lab,lang,state.draft,field,literal);
  const different=literal!==field.original;
  const info=bounds?'Whole numbers from '+bounds.min+' to '+bounds.max+'.'
    :id==='path'?'Start with a letter. Use up to 40 letters, digits, underscores or hyphens. Avoid device names.'
    :id==='read'?'Each spelling requests the same read access.':id==='share'?'Choose whether a second, compatible reader can open this file.':lab?.guide.input;
  function apply(run:boolean){
    if(proposed&&(run||different))submit(proposed.range,proposed.draft,run);
  }
  return <form onSubmit={e=>{e.preventDefault();apply(false);}}
    onKeyDown={e=>{
      if((e.ctrlKey||e.metaKey)&&!e.nativeEvent.isComposing&&e.key==='Enter'){e.preventDefault();apply(true);}
    }}>
    <div className="input-title"><h3>{name}</h3><small>Line {field.range.line} · Col {field.range.column}</small></div>
    <p id="literal-help">{info}</p>
    <div className="input-options">
      {choices.map(item=><button type="button" key={item.value} aria-pressed={literal===item.value}
        onClick={()=>write(item.value)}>
        <code>{id==='path'?item.label:item.value}</code>{id!=='path'&&item.label!==item.value&&<span>{item.label}</span>}
      </button>)}
    </div>
    {bounds&&<div className="input-range">
      <input aria-label={name+' value'} type="text" maxLength={8} inputMode="numeric" value={literal}
        autoComplete="off" aria-invalid={!proposed} aria-describedby="literal-help literal-status" onChange={e=>write(e.target.value)}/>
      <input type="range" aria-label={name+' slider'} min={bounds.min} max={bounds.max} step={1}
        value={proposed?+literal:bounds.min} onChange={e=>write(e.target.value)}/>
    </div>}
    {id==='path'&&<label className="input-path"><span>C:/Atlas/</span>
      <input aria-label="Base file name" value={literal.slice(10,-5)} spellCheck={false} autoComplete="off"
        maxLength={40} aria-invalid={!proposed} aria-describedby="literal-help literal-status"
        onChange={e=>write('"C:/Atlas/'+e.target.value+'.txt"')}/><span>.txt</span></label>}
    <EditPreview field={field} literal={literal} source={state.draft}/>
    <p id="literal-status" role="status" className={proposed?'positive':'input-problem'}>
      {proposed?<><Icon name="check" size={15}/>{different?'Valid edit · Only this value changes.':'Current input · Choose a new value to edit.'}</>
        :bounds?'Use decimal digits within the range, without a sign or leading zeroes.':id==='path'?'Choose a valid name that fits the 16 KiB example.':'This edit does not fit the starter example.'}
    </p>
    <div className="actions input-actions">
      <button type="button" onClick={close}>Cancel</button>
      <button type="submit" disabled={!proposed||!different}>Apply edit</button>
      <button type="button" className="primary" disabled={!proposed} onClick={()=>apply(true)}
        title="Apply and simulate (Ctrl + Enter)"><Icon name="play" size={14}/>{different?'Apply and simulate':'Simulate'}</button>
    </div>
    <small>Simulation only · No code runs or reads your files.</small>
  </form>;
}

function InputPanel({offset,submit,focus,close}:{offset:number;submit:Submit;focus:Move;close:()=>void}){
  const {atlas,state,current}=useBench();
  const lab=atlas.chapter?.lab;
  const {draft}=state;
  const {language,title}=atlas.example(current.exampleId);
  const {fields,diagnostic}=useMemo(()=>inputPlan(lab,language,draft),[lab,language,draft]);
  const [selected,select]=useState(()=>fields.find(f=>offset>=f.range.start&&offset<=f.range.end)?.id);
  const field=fields.find(f=>f.id===selected)??fields[0];
  return <div className="input-edit">
    <div className="input-head"><Icon name="code" size={18}/><b>{title}</b><span>{lab?.call??'File open'}</span></div>
    {diagnostic&&<div className="input-notice">
      <strong>Line {diagnostic.line} · {diagnostic.message}</strong>
      <p>{field?repairHint(field):diagnostic.action}</p>
      {!field&&<button type="button" className="primary" onClick={()=>focus(diagnostic)}>Focus issue</button>}
    </div>}
    {fields.length>1&&<div className="input-pick">
      {fields.map(f=><button key={f.id} type="button" aria-pressed={field===f}
        onClick={()=>select(f.id)}>{f.name}</button>)}
    </div>}
    {field&&<InputForm key={field.id} field={field} close={close} submit={submit}/>}
  </div>;
}

export function useInputEditor(move:Move,clear:()=>void){
  const {dispatch,state,current}=useBench();
  const launcher=useRef<HTMLButtonElement>(null);
  const cursor=useRef(-1);
  const [opened,set]=useState<{key:string;keyboard:boolean;offset:number}|null>(null);
  const key=current.exampleId+'/'+state.revision;
  const host=launcher.current?.closest('.shell');
  function open(keyboard:boolean){
    dispatch({type:'pause'});
    set({key,keyboard,offset:keyboard?cursor.current:-1});
  }
  function close(){set(null);if(opened?.keyboard)focusAfterOpen('editor');}
  function focus(range:Range){
    set(null);
    dispatch({type:'simulate',validateOnly:true});
    move({...range});
  }
  function submit(range:Range,draft:string,run:boolean){
    set(null);clear();
    if(draft!==state.draft)dispatch({type:'edit',text:draft});
    if(run)dispatch({type:'simulate',validateOnly:false});
    move({...range});
  }
  return {
    previewFix:dialogOpener(()=>open(false)),
    locate(line:number,column:number){
      const lines=state.draft.split('\n');
      cursor.current=lines.slice(0,line-1).reduce((pos,s)=>pos+s.length+1,0)+column-1;
    },
    shortcut(e:KeyboardEvent<HTMLDivElement>){
      if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key===' '&&!e.nativeEvent.isComposing){
        e.preventDefault();e.stopPropagation();
        if(!e.repeat)open(true);
      }
    },
    control:<>
      <button type="button" className="edit-input-button" ref={launcher} onClick={dialogOpener(()=>open(false))}
        aria-label="Edit inputs" aria-haspopup="dialog" aria-keyshortcuts="Control+Space Meta+Space"
        title="Edit inputs (Ctrl + Space in the editor)"><Icon name="filter" size={16}/><span>Inputs</span></button>
      {opened?.key===key&&host&&createPortal(<Dialog title="Edit inputs" close={close}>
        <InputPanel offset={opened.offset} submit={submit} focus={focus} close={close}/>
      </Dialog>,host)}
    </>,
  };
}
