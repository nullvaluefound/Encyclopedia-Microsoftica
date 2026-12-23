import {ActivityLink} from './ActivityLink';
import { lazy, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { EditorProps } from '../../application/ports.ts';
import {labLanguages,type Program,type Operation} from '../../domain/content/catalog-schema.ts';
import { byteLimit,type Language,type Range } from '../../domain/simulation/recognizer.ts';
import { listing,maxCalls,readProgram,runProgram,statement,type ProgramFrame } from '../../domain/simulation/program.ts';
import { compareStatement,translatedLine } from '../../application/program-comparison.ts';
import { marked } from './Fragments';
import { ProgressSave } from './ProgressSave';
import { useBench } from './session';
import { PlainProgram } from './PlainProgram';
import { EditorSlot, useEditorSlot } from './EditorSlot';
import { focusAfterOpen, focusNextFrame, initialDialogFocus } from './focus';
import { Icon } from './Icon';
import { ProgramScene } from './ProgramScene';
import {lineForm,placeCall,suggestions,type Suggestion} from '../../application/program-assist.ts';
import {Completions} from './Completions';
import {afterRevision,type Direction} from '../../application/program-history.ts';
import {ProgramFinder} from './ProgramFinder';
import { FileLinks } from './FileButton';
import type {ProgramTarget} from './ProgramButton';
import { ProgramDebug } from './ProgramDebug';
import { CompareRuns } from './CompareRuns';
import { visibleSnapshot } from '../../domain/simulation/window-loop.ts';
import { Dialog,Enhancement } from './Controls';
import { CallMap } from './CallMap';
import {CallChange,type PendingCall} from './CallChange';
import '../styles/program.css';
import '../styles/program-assist.css';

const PenLab=lazy(()=>import('./PenLab'));
const WindowLoop=lazy(()=>import('./WindowLoop'));
const names={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
type Commands=Program['calls'];
type Props={program:Program;close():void};
const description='Simulation only. One palette call per line. Ctrl or Command Enter simulates. Type a call name and use Alt Down for suggestions. Ctrl Space opens the call palette. F2 previews a line. Tab leaves the editor.';

function Sources({call,program,close}:Props&{call:Commands[number]}){
  const {atlas,dispatch}=useBench();
  return <div className="program-sources">
    <button type="button" onClick={()=>{
      close();
      dispatch({type:'topic',id:'workflow.'+program.id,selectedId:'component.'+call.component,pane:'context'});
      focusAfterOpen('context');
    }}><Icon name="layers" size={16}/>Inspect component</button>
    <FileLinks topic={'workflow.'+program.id} op={call.op}/>
    <details><summary>References · {call.sources.length}</summary>
      {call.sources.map(key=>{
        const ref=atlas.directory.index.get('source.atlas.'+key);
        return ref?.kind==='source'&&<a key={key} target="_blank" rel="noreferrer" href={ref.url}>
          <Icon name="source" size={16}/>{ref.title}<span className="sr"> (opens in new tab)</span></a>;
      })}
    </details>
  </div>;
}

function Inputs({call,language,alternate,add,full,canReplace,preview}:{call:Commands[number];language:Language;alternate:Language|undefined;preview(values:number[]):void;
  add:(text:string,replace:boolean)=>void;full:boolean;canReplace:boolean}){
  const [values,set]=useState(()=>call.fields.map(field=>field.value));
  const code=statement(call,language,values);
  return <>
    {call.fields.map(({name,min,max},i)=><label key={name}>{name}
      <select value={values[i]} onChange={e=>set(values.map((v,index)=>index===i?Number(e.currentTarget.value):v))}>
        {Array.from({length:max-min+1},(_,at)=>min+at).map(n=><option key={n}>{n}</option>)}
      </select>
    </label>)}
    <div className="program-insert">
      <button type="button" disabled={full} onClick={()=>add(code,false)}>Append call</button>
      <button type="button" disabled={!canReplace} onClick={()=>add(code,true)}>Replace line</button>
      <button type="button" onClick={e=>{e.currentTarget.focus();preview(values);}}><Icon name="diagram" size={14}/>Preview</button>
    </div>
    <code>{code}</code>
    {alternate&&alternate!==language&&<>
      <small>Search preview · {names[alternate]}. Your editor stays in {names[language]}.</small>
      <code>{statement(call,alternate,values)}</code>
    </>}
  </>;
}

function SameCall({language,frame,swap,other,setOther}:{
  language:Language;frame:ProgramFrame;swap():void;other:Language;setOther(next:Language):void;
}){
  const {call,step}=frame;
  const form=(key:Language)=>compareStatement(call,key,step.args);
  return <section className="same-call" aria-label="Compare this call">
    <div>
      <strong>Line {frame.range.line} · {names[language]}</strong>
      <button type="button" onClick={swap} aria-label="Swap program languages" title="Swap program languages"><Icon name="swap"/></button>
      <select aria-label="Compare program with" value={other} onChange={e=>setOther(e.currentTarget.value as Language)}>
        {labLanguages.map(key=>key!==language&&<option key={key} value={key}>{names[key]}</option>)}
      </select>
    </div>
    {[language,other].map(key=><code key={key}><b>{names[key]}</b>{marked(form(key))}</code>)}
    {!!step.args.length&&<small>{call.fields.map((field,i)=>field.name+' '+step.args[i]).join(' · ')}</small>}
    <details><summary>Read the bindings</summary>
      {([language,other] as const).map(key=>{
        const cue=form(key).cue;
        return <p key={key}><b>{names[key]}</b> · {cue?<><code>{cue.code}</code> · {cue.note}</>:call.guidance}</p>;
      })}
      <p>Both forms describe one simulated call. Prepared bindings supply the setup.</p>
    </details>
  </section>;
}

function Lab({program,close,browsing,initialOp,requested,choose}:Props&{choose(id:string):void;browsing:boolean;initialOp:Operation|undefined;requested:Language|undefined}){
  const {state,atlas,dispatch,current,env}=useBench();
  const slot=useEditorSlot();
  const draft=state.programDrafts[program.id];
  const language=draft?.language??requested??atlas.example(current.exampleId).language;
  const starter=listing(program,language,program.starter);
  const text=draft?.text??starter;
  const solution=listing(program,language,program.solution);
  const execution=useMemo(()=>runProgram(program,language,text,atlas.directory.digest),[program,language,text,atlas.directory.digest]);
  const timeline=execution.ok?execution.timeline:[];
  const [debugging,debug]=useState(false);
  const [comparingRuns,openRuns]=useState(false);
  const [playing,play]=useState(false);
  const [comparing,compare]=useState(false);
  const [mapping,map]=useState(false);
  const [preferred,setPreferred]=useState<Language>(language==='python'?'c':'python');
  const other=preferred===language?(language==='python'?'c':'python'):preferred;
  const [speed,rate]=useState(1);
  const [at,seek]=useState(-1);
  const [interactive,interact]=useState(false);
  const windowLab=program.model==='viewLife';
  const sample=windowLab&&visibleSnapshot(timeline,at);
  const [attempted,check]=useState(false);
  const [tooBig,warn]=useState(false);
  const [jump,move]=useState<Range|null>(null);
  const [row,target]=useState(1);
  const [op,pick]=useState<Operation|undefined>(initialOp??program.calls[0]?.op);
  const [proposed,propose]=useState<PendingCall>();
  const [hidden,hide]=useState(false);
  const [conversion,explain]=useState('');
  const panel=useRef<HTMLElement>(null);
  const write=useRef<HTMLDivElement>(null);
  const palette=useRef<HTMLSelectElement>(null);
  useLayoutEffect(()=>{
    if(!initialOp)return;
    return initialDialogFocus(palette.current,()=>{
      palette.current?.focus({preventScroll:true});
      palette.current?.scrollIntoView({block:'center'});
    });
  },[initialOp]);
  const initial=timeline[0]?.before;
  const frame=timeline[at];
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const issue=attempted&&!execution.ok?execution.error:undefined;
  const complete=at>=0&&at===timeline.length-1;
  const earned=!!state.study.programGoals?.['workflow.'+program.id];
  const call=program.calls.find(c=>c.op===op)??program.calls[0];
  const lines=text.split('\n');
  const selected=Math.max(1,Math.min(row,lines.length));
  const blocked=lines.length>48;
  const completions=useMemo(()=>hidden||execution.ok||attempted?[]:suggestions(program,language,text,selected),
    [program,language,text,selected,hidden,execution,attempted]);
  function accept(value:Suggestion){
    edit(value.proposal.text);
    target(value.selection.line);
    move(value.selection);
    pick(value.call.op);
  }
  function dismiss(){
    hide(true);
    const end=lines.slice(0,selected).join('\n').length;
    move({start:end,end,line:selected,column:(lines[selected-1]?.length??0)+1});
  }
  function previewLine(){
    if(!call)return;
    play(false);
    propose({...lineForm(program,language,lines[selected-1]??'',call),mode:'replace'});
  }
  function applyLine(proposal:{text:string;line:number}){
    propose(undefined);
    edit(proposal.text);
    target(proposal.line);
    const lines=proposal.text.split('\n');
    const start=lines.slice(0,proposal.line-1).join('\n').length+(proposal.line>1?1:0);
    move({start,end:start+(lines[proposal.line-1]?.length??0),line:proposal.line,column:1});
  }
  function changeLanguage(next:Language){
    if(!execution.ok||next===language)return;
    const translated=listing(program,next,execution.ir.commands);
    const checked=readProgram(program,next,translated);
    if(!checked.ok){
      play(false);
      explain(names[next]+' · '+checked.error.message+' '+checked.error.action+' Your draft is unchanged.');
      return;
    }
    const line=translatedLine(timeline,at,selected);
    if(next===other)setPreferred(language);
    edit(translated,next);
    target(line);
    // The validated commands have the same order and model in every binding.
    // Stop playback at this ordinal even when the original had blank lines.
    seek(at);
  }
  function history(direction:Direction){
    const saved=(direction==='undo'?draft?.past:draft?.future)?.at(-1);
    if(!saved)return;
    const range=afterRevision(text,saved.text);
    target(range.line);move(range);
    hide(false);explain('');
    warn(false);check(false);play(false);seek(-1);
    dispatch({type:'program-history',id:program.id,direction});
  }
  function edit(value:string,next=language){
    if(byteLimit(value)!==value.length){warn(true);return;}
    hide(false);explain('');
    move(null);warn(false);check(false);play(false);seek(-1);
    dispatch({type:'program-edit',id:program.id,text:value,language:next,initialLanguage:language});
  }
  function changeRow(line:number,action:'remove'|'up'|'down'|'append'|'replace',code=''){
    const i=line-1;
    let next=line;
    if(action==='remove'){
      lines.splice(i,1);
      next=Math.max(1,Math.min(line,lines.length));
    }else if(action==='up'||action==='down'){
      const adjacent=action==='up'?i-1:i+1;
      const swap=lines[adjacent];
      if(swap===undefined)return;
      lines[adjacent]=lines[i]??'';
      lines[i]=swap;
      next=adjacent+1;
    }else{
      const proposal=placeCall(text,line,action,code);
      edit(proposal.text);
      target(proposal.line);
      return;
    }
    edit(lines.join('\n'));
    target(next);
  }
  function showResult(){
    if(!window.matchMedia('(max-width:850px)').matches)return;
    const result=panel.current;
    if(!result)return;
    result.focus({preventScroll:true});
    requestAnimationFrame(()=>{
      if(document.activeElement===result)result.scrollIntoView({block:'start'});
    });
  }
  // The editor and output stack on a phone. Keep the step controls
  // and the updated return value together when returning from the list.
  // Playback ticks never move the scroll position or keyboard focus.
  function fromControls(next:number,auto=false){
    step(next,auto);
    if(window.matchMedia('(max-width:850px)').matches)panel.current?.scrollIntoView({block:'start'});
  }
  function step(next:number,auto=false){
    play(auto);check(true);move(null);
    if(execution.ok&&next===timeline.length-1)dispatch({type:'program-check',id:program.id,language});
    if(execution.ok){
      seek(next);
      const line=timeline[next]?.range.line;
      if(line)target(line);
    }else target(execution.error.line);
  }
  function simulate(){
    step(timeline.length-1);
    showResult();
  }
  useEffect(()=>{
    if(!playing)return;
    if(manual||complete||document.hidden||browsing){play(false);return;}
    return env.later(()=>{
      const next=at+1;
      if(next===timeline.length-1)dispatch({type:'program-check',id:program.id,language});
      seek(next);
      const line=timeline[next]?.range.line;
      if(line)target(line);
    },2000/speed);
  },[at,browsing,complete,dispatch,env,language,manual,playing,program.id,speed,timeline]);
  useEffect(()=>{
    function hidden(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[]);
  const error=tooBig?'That edit exceeds 16 KiB. Your previous program is intact.':issue?'Line '+issue.line+', column '+issue.column+' · '+issue.message:'';
  const location=mapping&&execution.ok?execution.ranges.find(r=>r.line===selected):undefined;
  const props:EditorProps={text,language,description,label:'Program editor',revision:0,jump,highlight:location??frame?.range??null,
    followLine:location?.line??frame?.range.line??issue?.line,
    issue:error,issueRange:issue,change(value){edit(value);},rejectSize(){warn(true);},
    locate(line){if(mapping)play(false);target(line);}
  };
  if(!call)return null;
  return <>
    <div className="program-goal">
      <ActivityLink to={{type:'program',id:program.id,language}} pause={()=>play(false)}/>
      <Icon name={earned?'check':'compass'}/><div>
      <strong>{earned?'Goal met':'Goal'}</strong> · {program.goal}</div>
      <div className="program-goal-tools">
        {program.model==='pen'&&<button type="button" aria-haspopup="dialog"
          onClick={e=>{e.currentTarget.focus({preventScroll:true});play(false);interact(true);}}>
          <Icon name="pen" size={16}/>Draw on grid</button>}
        {windowLab&&<button type="button" aria-haspopup="dialog" disabled={!sample}
          onClick={e=>{e.currentTarget.focus({preventScroll:true});play(false);interact(true);}}>
          <Icon name="pc" size={16}/>Interact with window</button>}
        <button type="button" aria-haspopup="dialog" disabled={!execution.ok} className="dbg-open"
          title={execution.ok?'Inspect breakpoints and watch values':'Correct the program before debugging'}
          onClick={e=>{e.currentTarget.focus({preventScroll:true});play(false);debug(true);}}>
          <Icon name="terminal" size={16}/>Debug
        </button>
        <button type="button" aria-pressed={mapping} disabled={!execution.ok&&!mapping} onClick={()=>{
          play(false);compare(false);map(!mapping);if(!mapping)showResult();
        }}><Icon name="graph" size={16}/>Call map</button>
        <button type="button" aria-haspopup="dialog" onClick={e=>{e.currentTarget.focus();play(false);openRuns(true);}}>
          <Icon name="sequence" size={16}/>Compare runs
        </button>
      </div>
    </div>
    {windowLab&&!sample&&<small className="loop-requires" role="status">
      To interact with a window, {execution.ok?'register its class, create it and step to ShowWindow with 1.':'fix the draft first.'}
    </small>}
    <div className="program-workspace">
      <div className="program-write" ref={write}>
        <div className="program-row">
          <select aria-label="Program language" value={language} disabled={!execution.ok}
            onChange={e=>changeLanguage(e.currentTarget.value as Language)}>
            {labLanguages.map(key=><option key={key} value={key}>{names[key]}</option>)}
          </select>
          <button type="button" className="primary" title="Simulate program (Ctrl or Command + Enter)" onClick={simulate}>
            <Icon name="play" size={14}/>Simulate program</button>
          <button type="button" disabled={!draft?.past.length} title="Undo (Ctrl or Command + Z)"
            onClick={()=>history('undo')}><Icon name="turn" size={15}/>Undo</button>
          <button type="button" disabled={!draft?.future.length} title="Redo (Ctrl or Command + Shift + Z)"
            onClick={()=>history('redo')}><Icon name="redo" size={15}/>Redo</button>
          <button type="button" onClick={()=>{edit(starter);target(1);}} disabled={text===starter}>
            <Icon name="reset" size={15}/>Starter</button>
        </div>
        <div className="program-code" onFocusCapture={slot.hold} onKeyDownCapture={e=>{
          if(completions.length&&!e.nativeEvent.isComposing&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey){
            if(e.key==='Escape'&&!e.altKey){
              e.preventDefault();e.stopPropagation();hide(true);return;
            }
            if(e.altKey&&e.key==='ArrowDown'){
              e.preventDefault();e.stopPropagation();
              write.current?.querySelector<HTMLButtonElement>('.call-completion')?.focus();
              return;
            }
          }
          if(e.key==='F2'&&!e.altKey&&!e.ctrlKey&&!e.shiftKey&&!e.metaKey&&!e.nativeEvent.isComposing){
            e.preventDefault();e.stopPropagation();
            if(!e.repeat)previewLine();
            return;
          }
          if((e.metaKey||e.ctrlKey)&&!e.nativeEvent.isComposing){
            const key=e.key.toLowerCase();
            if(!e.altKey&&(key==='z'||key==='y')){
              e.preventDefault();e.stopPropagation();
              history(key==='y'||e.shiftKey?'redo':'undo');
              return;
            }
            if(e.key==='Enter'){e.preventDefault();simulate();}
            if(e.code==='Space'||e.key===' '){e.preventDefault();palette.current?.focus();}
          }
        }}>
          <EditorSlot slot={slot} options={props} Basic={PlainProgram} program/>
        </div>
        {tooBig&&<p role="alert">{error}</p>}
        {conversion&&<p className="warning" role="alert">{conversion}</p>}
        <Completions items={completions} language={language} accept={accept} close={dismiss}/>
        <div className="program-row program-lines">
          <select aria-label="Selected line" value={selected} onChange={e=>{if(mapping)play(false);target(Number(e.currentTarget.value));}}>
            {lines.slice(0,48).map((_,index)=>index+1).map(n=><option key={n} value={n}>Line {n}</option>)}
          </select>
          <button type="button" disabled={blocked||selected===1} aria-label="Move line up" title="Move line up" onClick={()=>changeRow(selected,'up')}><Icon name="up"/></button>
          <button type="button" disabled={blocked||selected>=lines.length} aria-label="Move line down" title="Move line down" onClick={()=>changeRow(selected,'down')}><Icon name="down"/></button>
          <button type="button" className="preview-line" aria-label="Preview selected line" title="Preview selected line (F2)"
            onClick={e=>{e.currentTarget.focus();previewLine();}}><Icon name="code" size={16}/></button>
          <button type="button" disabled={blocked||!text} onClick={()=>changeRow(selected,'remove')}>Remove</button>
          <button type="button" disabled={!text} onClick={()=>{edit('');target(1);}}>Clear</button>
          <button type="button" aria-pressed={comparing} disabled={!execution.ok&&!comparing}
            onClick={()=>{compare(!comparing);map(false);play(false);if(!comparing)showResult();}}>
            <Icon name="swap" size={15}/>Compare calls
          </button>
        </div>
        <small>{execution.ok?execution.ir.commands.length+' of '+maxCalls+' calls · One per line · F2 preview · Ctrl + Space palette':
          completions.length?'Choose a suggestion or keep typing. Escape dismisses suggestions.':
          text.trim()?'Use Simulate program to find the issue. Fix it before switching languages.':
          'Type the start of a call name for suggestions or choose a call below.'}</small>
        <div className="program-palette">
          <label>Call palette<select ref={palette} value={call.op} onChange={e=>pick(e.currentTarget.value as Operation)}>
            {program.calls.map(c=><option key={c.op} value={c.op}>{c.label}</option>)}
          </select></label>
          <Inputs key={call.op} call={call} language={language} alternate={op===initialOp?requested:undefined} add={(value,replace)=>changeRow(selected,replace?'replace':'append',value)}
            preview={values=>{play(false);propose({call,values,mode:!text||!lines[selected-1]?.trim()?'replace':'append'});}}
            full={blocked||(execution.ok&&execution.ir.commands.length>=maxCalls)||(lines.length===48&&!!lines.at(-1)?.trim())} canReplace={!blocked&&!!text}/>
          <small>{call.guidance}</small>
        </div>
        <Sources program={program} call={call} close={close}/>
      </div>
      <section className="program-run" aria-label="Program output" tabIndex={-1} ref={panel}>
        <div className="program-row">
          <b>{timeline.length?'Step '+(at+1)+' / '+timeline.length:'Program output'}</b>
          <button type="button" aria-label="Previous call" title="Previous call" disabled={at<0} onClick={()=>fromControls(at-1)}>
            <Icon name="back"/>
          </button>
          <button type="button" aria-label="Next call" title="Next call" disabled={complete} onClick={()=>fromControls(at+1)}>
            <Icon name="step" size={15}/>Step
          </button>
          {!manual&&<>
            <button type="button" onClick={()=>playing?play(false):fromControls(complete||at<0?0:at,true)}
              disabled={!timeline.length}>
              <Icon name={playing?'pause':'play'} size={15}/>{playing?'Pause':complete?'Replay':'Play'}
            </button>
            <select aria-label="Program playback speed" value={speed} onChange={e=>rate(Number(e.currentTarget.value))}>
              {[0.5,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}
            </select>
          </>}
        </div>
        <div className="program-scope">
          <small>Simulation · {frame?'Line '+frame.range.line+' · '+frame.call.name:program.title}</small>
          {mapping&&<button type="button" className="text-link hide-call-map" onClick={()=>{
            play(false);map(false);panel.current?.focus({preventScroll:true});
          }}><Icon name="chart" size={15}/>Show state</button>}
          <button type="button" className="text-link" onClick={()=>{
            play(false);
            const region=write.current;
            region?.scrollIntoView({block:'start'});
            region?.querySelector<HTMLElement>('select:not(:disabled), button:not(:disabled)')?.focus({preventScroll:true});
          }}><Icon name="up" size={14}/>Back to editor</button>
        </div>
        {manual&&<small>Manual playback · use Step or choose a call below.</small>}
        {!!issue&&<div role="alert" className="program-error"><b>{error}</b><p>{issue.action}</p>
          <button type="button" onClick={()=>move({...issue})}>Focus issue</button></div>}
        {!execution.ok&&!issue&&<p>Check the program to preview its state changes.</p>}
        {execution.ok&&initial&&<>
          {comparing&&timeline[0]&&<SameCall language={language} frame={frame??timeline[0]}
            other={other} setOther={value=>{play(false);setPreferred(value);}} swap={()=>changeLanguage(other)}/>}
          {mapping&&<CallMap program={program} run={execution} at={at} line={selected} pause={()=>play(false)}
            pick={n=>{play(false);target(n);move(null);}}
            go={index=>{step(index);panel.current?.focus({preventScroll:true});showResult();}}
            locate={range=>{play(false);target(range.line);move({...range});}}
            inspect={id=>{
              play(false);close();
              dispatch({type:'topic',id:'workflow.'+program.id,selectedId:id,pane:'architecture',route:'explore'});
              focusAfterOpen('map');
            }}/>}
          {mapping&&<strong className="call-map-state">{frame?'State at line '+frame.range.line:'State before the first call'}</strong>}
          <ProgramScene id={program.model} frame={frame} initial={initial}/>
          <div className="program-feedback" role="status">
            {frame?<><code data-kind={frame.kind}>{frame.answer}</code><p>{frame.note}</p></>:
              <p>{program.description} Step through the calls or simulate the whole program.</p>}
            {complete&&<b className={execution.won?'positive':''}>{execution.won?'Goal reached on this run.':
              execution.stopped?'Program stopped on line '+frame?.range.line+'.':'Run complete. Try another sequence to meet the goal.'}</b>}
            {complete&&execution.won&&earned&&<ProgressSave/>}
          </div>
          <div className="program-trace">
            {timeline.map((item,i)=><button key={item.range.line} type="button" aria-current={at===i?'step':undefined}
              onClick={()=>{step(i);showResult();}}>
              <b>{item.range.line}</b><span>{item.call.label}</span>
              <small>{i<=at?item.answer:item.call.name}</small>
            </button>)}
          </div>
          {frame&&<div className="program-current">
            <button type="button" className="text-link" onClick={()=>{play(false);move({...frame.range});}}>
              <Icon name="code" size={16}/>Line {frame.range.line} · {frame.call.name}
            </button>
            <Sources program={program} call={frame.call} close={close}/>
          </div>}
        </>}
      </section>
    </div>
    <div className="program-notes">
      <details><summary>Setup and limits</summary>
        <p>{program.assumption}</p>
        <p>Only the exact calls shown in the palette and their listed values are recognized. Indent or add blank lines within 48 lines, 16 calls, 500 tokens and 16 KiB.
          The lab supplies prepared handles, bindings and buffers and records return values.
          Each simulation starts fresh. No fragment runs on your computer.</p>
      </details>
      <details><summary>Hint</summary><p>{program.hint}</p></details>
      <details><summary>Worked solution</summary>
        <pre>{solution}</pre>
        <button type="button" disabled={text===solution} onClick={()=>{edit(solution);target(1);}}>Load solution</button>
        <small>Use Undo to return to your draft.</small>
      </details>
    </div>
    <small>Your edits stay in this tab. Only the completed goal is added to your learning record.</small>
    {interactive&&program.model==='pen'&&<Dialog title="GDI drawing board" close={()=>interact(false)}>
      <Enhancement loading={<p role="status">Preparing the drawing board…</p>}
        fallback={<p role="alert">The drawing board could not load. Continue with the GDI pen in the editor.</p>}>
        <PenLab initial={language} edited={()=>{
          move(null);check(false);seek(-1);warn(false);target(1);explain('');play(false);hide(false);map(false);
        }} back={()=>interact(false)}/>
      </Enhancement>
    </Dialog>}
    {interactive&&sample&&<Dialog title="Window message lab" close={()=>interact(false)}>
      <Enhancement loading={<p role="status">Preparing the sample window…</p>}
        fallback={<p role="alert">The window could not load. You can still step through this program in the editor.</p>}>
        <WindowLoop sample={sample} language={language} choose={id=>{interact(false);choose(id);}} inspect={(topic,id)=>{
          interact(false);close();
          dispatch({type:'topic',id:'workflow.'+topic,selectedId:'component.'+id,pane:'context'});
          focusAfterOpen('context');
        }}/>
      </Enhancement>
    </Dialog>}
    {debugging&&execution.ok&&<ProgramDebug program={program} language={language} run={execution} start={complete?0:at+1}
      close={()=>debug(false)} edit={range=>{debug(false);target(range.line);move({...range});}}/>}
    {comparingRuns&&<CompareRuns program={program} language={language} text={text} close={()=>openRuns(false)}
      locate={range=>{openRuns(false);target(range.line);move({...range});}}
      load={take=>{openRuns(false);edit(take.source,take.language);target(1);move({line:1,column:1,start:0,end:0});}}/>}
    {proposed&&<CallChange initial={proposed} program={program} text={text} selected={selected}
      language={language} change={applyLine} close={()=>propose(undefined)}/>}
  </>;
}

export default function ProgramLab({close,initial}:{close():void;initial:ProgramTarget}){
  const {atlas,state}=useBench();
  const programs=atlas.directory.catalog?.programs??[];
  const [id,select]=useState(initial.id??atlas.chapter?.id);
  const [browsing,browse]=useState(false);
  const selector=useRef<HTMLSelectElement>(null);
  const active=programs.find(item=>item.id===id)??programs[0];
  if(!active)return <p>There are no multi-call labs in this edition.</p>;
  return <div className="program-lab">
    <div className="program-choice">
      <select ref={selector} value={active.id} title={active.title} aria-label="Multi-call lab" onChange={e=>select(e.currentTarget.value)}>
        {programs.map((p,i)=><option value={p.id} key={p.id}>
          {i+1} · {p.title}{state.study.programGoals?.['workflow.'+p.id]?' ✓':''}
        </option>)}
      </select>
      <button type="button" aria-haspopup="dialog" onClick={e=>{e.currentTarget.focus();browse(true);}}>
        <Icon name="search" size={16}/>Browse labs
      </button>
      <small><b>{Object.keys(state.study.programGoals??{}).length} / {programs.length} goals met</b> · Simulated calls only</small>
    </div>
    <Lab key={active.id} program={active} choose={next=>{
      select(next);
      focusNextFrame(()=>selector.current?.focus());
    }} close={close} browsing={browsing} initialOp={active.id===initial.id?initial.op:undefined}
      requested={active.id===initial.id?initial.language:undefined}/>
    {browsing&&<ProgramFinder current={active} close={()=>browse(false)} choose={next=>{
      browse(false);select(next);
      focusNextFrame(()=>selector.current?.focus());
    }}/>}
  </div>;
}
