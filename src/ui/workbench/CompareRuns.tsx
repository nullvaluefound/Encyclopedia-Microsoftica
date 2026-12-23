import {useEffect,useMemo,useRef,useState} from 'react';
import type { Instruction,Program } from '../../domain/content/catalog-schema.ts';
import type { Language,Range } from '../../domain/simulation/recognizer.ts';
import { alignRuns,defaultPair,programTakes,savedRunCount,tryChange,type Aligned,type Moment,type Take } from '../../application/program-runs.ts';
import { compareStatement } from '../../application/program-comparison.ts';
import { marked } from './Fragments';
import { Confirm,Dialog } from './Controls';
import { Icon } from './Icon';
import { ProgramScene,stateLabel } from './ProgramScene';
import { useBench } from './session';
import '../styles/lab-runs.css';

const languages={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
const labels={call:'Call',input:'Input',reach:'Reached',output:'Result',state:'State'};
type Props={
  program:Program;language:Language;text:string;close():void;
  load(take:Take):void;locate(range:Range):void;
};

function summary(take:Take){
  const {run}=take;
  const count=run.ir.commands.length;
  const ending=run.stopped?'Stopped at '+run.timeline.length:run.won?'Goal met':'Goal open';
  return count+(count===1?' call':' calls')+' · '+ending;
}
function title(take:Take){
  return take.name+' · '+languages[take.language];
}

function Source({side,takes,value,choose}:{side:'A'|'B';takes:Take[];value:Take;choose(t:Take):void}){
  return <div className="runs-source" data-side={side}>
    <b>{side}</b>
    <select aria-label={'Program '+side} value={value.name} onChange={e=>{
      const take=takes.find(t=>t.name===e.currentTarget.value);
      if(take)choose(take);
    }}>
      {takes.map(t=><option key={t.name} value={t.name}>{title(t)}</option>)}
    </select>
    <small>{summary(value)}</small>
  </div>;
}

function Board({side,program,take,moment,index,locate}:{
  side:'A'|'B';program:Program;take:Take;moment:Moment|undefined;index:number;locate(range:Range):void;
}){
  const frame=moment?.frame;
  return <section className="runs-board" data-side={side} aria-label={'Run '+side}>
    <div className="runs-label">
      <strong>{side} · {title(take)}</strong>
      {moment&&<span>{frame&&take.draft?'Line '+frame.range.line:'Call '+(index+1)} · {moment.call.label}</span>}
    </div>
    {moment&&<code className="runs-code">{marked(compareStatement(moment.call,take.language,moment.command.args))}</code>}
    {frame?<><ProgramScene id={program.model} frame={frame} initial={frame.before}/>
      <div className="program-feedback"><code data-kind={frame.kind}>{frame.answer}</code>
        <p>{frame.note}</p>
      </div>
      {take.draft&&<button type="button" className="text-link" onClick={()=>locate(frame.range)}>
        <Icon name="code" size={16}/>Go to line {frame.range.line}
      </button>}
    </>:<div className="runs-ended">
      <Icon name="conditional" size={28}/>
      <strong>{moment?'Unreached call':'No call here'}</strong>
      <p>{take.run.stopped?'This simulation stopped at call '+take.run.timeline.length+'.':
        'This program ends after call '+take.run.timeline.length+'.'}</p>
    </div>}
  </section>;
}

function Change({program,moment,index,change}:{program:Program;moment:Moment;index:number;change(command:Instruction):void}){
  const {call,command}=moment;
  return <div className="runs-change">
    <label>Try B · Call {index+1}
      <select value={command.op} onChange={e=>{
        const candidate=program.calls.find(c=>c.op===e.currentTarget.value);
        if(candidate)change({op:candidate.op,args:candidate.fields.map(f=>f.value)});
      }}>
        {program.calls.map(c=><option key={c.op} value={c.op}>{c.label} · {c.name}</option>)}
      </select>
    </label>
    {call.fields.map(({name,min,max},i)=><label key={name}>{name}
      <select value={command.args[i]} onChange={e=>{
        const args=command.args.slice();
        args[i]=Number(e.currentTarget.value);
        change({op:command.op,args});
      }}>
        {Array.from({length:max-min+1},(_,at)=>min+at).map(n=><option key={n} value={n}>{n}</option>)}
      </select>
    </label>)}
    <small>{call.guidance}</small>
  </div>;
}

function Quick({side,item,model}:{side:'A'|'B';item:Moment|undefined;model:Program['model']}){
  const frame=item?.frame;
  return <div data-side={side}>
    <strong>{side} · {item?.call.name??'No call'}</strong>
    {item&&(frame?<><code>{frame.answer}</code>
      <small>{stateLabel(model,frame.before)} → {stateLabel(model,frame.after)}</small>
    </>:<small>Unreached call</small>)}
  </div>;
}

function describe(row:Aligned,index:number){
  const a=row.left?.call.name,b=row.right?.call.name;
  return 'Call '+(index+1)+' · '+(a===b?a:(a??'No call')+' / '+(b??'No call'))+' · '+
    (row.changes.length?row.changes.map(k=>labels[k]).join(' · '):'Match');
}
function firstChange(rows:Aligned[]){
  return rows.findIndex(row=>row.changes.length>0);
}

export function CompareRuns(props:Props){
  const {state,atlas}=useBench();
  const {program,language,text}=props;
  const recent=state.labRuns[program.id];
  const digest=atlas.directory.digest;
  const takes=useMemo(()=>programTakes(program,language,text,digest,recent??[]),[digest,program,language,text,recent]);
  const {left,right}=defaultPair(takes);
  if(!left||!right)return <Dialog title="Compare runs" close={props.close}><p>Restore a recognized program to compare runs.</p></Dialog>;
  return <Viewer {...props} takes={takes} initialA={left} initialB={right}/>;
}

function Viewer({program,language,text,close,takes,initialA,initialB,load,locate}:Props&{takes:Take[];initialA:Take;initialB:Take}){
  const {state,dispatch,env,atlas}=useBench();
  const [pair,select]=useState({a:initialA,b:initialB});
  const {a,b}=pair;
  const [sample,remember]=useState<Take>();
  const [action,confirm]=useState<'load'|'clear'>();
  const [issue,warn]=useState('');
  const [playing,play]=useState(false);
  const [speed,setSpeed]=useState(1);
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const recent=state.labRuns[program.id];
  const rows=useMemo(()=>alignRuns(program,a,b),[a,b,program]);
  const first=firstChange(rows);
  const [at,seek]=useState(()=>Math.max(first,0));
  const row=rows[at];
  const last=rows.length-1;
  const strip=useRef<HTMLDivElement>(null);
  const header=useRef<HTMLElement>(null);
  const controls=useRef<HTMLElement>(null);
  function jump(to:HTMLElement|null){
    play(false);
    to?.scrollIntoView({block:'start'});
    to?.focus({preventScroll:true});
  }

  useEffect(()=>{
    if(!playing)return;
    if(manual||at>=last||document.hidden){play(false);return;}
    return env.later(()=>seek(at+1),2600/speed);
  },[at,env,last,manual,playing,speed]);
  useEffect(()=>{
    function stop(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',stop);
    return ()=>document.removeEventListener('visibilitychange',stop);
  },[]);
  useEffect(()=>{
    const band=strip.current;
    const button=band?.children.item(at);
    if(!button||!band)return;
    const item=button.getBoundingClientRect(),box=band.getBoundingClientRect();
    if(item.left<box.left+3)band.scrollLeft+=item.left-box.left-4;
    else if(item.right>box.right-3)band.scrollLeft+=item.right-box.right+4;
  },[at]);
  function go(i:number){
    play(false);warn('');seek(i);
  }
  function choose(x:Take,y:Take){
    select({a:x,b:y});
    go(Math.max(0,firstChange(alignRuns(program,x,y))));
  }
  function change(command:Instruction){
    play(false);
    const update=tryChange(program,b,atlas.directory.digest,at,command);
    if(!update)return;
    if(!update.ok){warn(update.issue.message+' '+update.issue.action);return;}
    warn('');remember(update.take);
    select({a:a===sample?{...a,name:'Pinned'}:a,b:update.take});
  }
  if(!row)return null;
  const choices=[...takes];
  for(const t of [a,b,sample])if(t&&!choices.some(x=>x.name===t.name))choices.push(t);
  const editor=takes.find(t=>t.draft);
  const current=b.language===language&&b.source===text;
  const next=rows.findIndex((entry,i)=>i>at&&entry.changes.length>0);
  return <Dialog title="Compare runs" close={close}>
    <div className="lab-runs">
      <div className="runs-intro"><b>{program.title} · Simulation only</b>
        <small>{editor?'A and B follow call order. Blank lines are skipped.':'Fix the unrecognized draft in the editor to include it.'}</small>
      </div>
      <div className="runs-pair">
        <Source side="A" takes={choices} value={a} choose={t=>choose(t,b)}/>
        <button type="button" title="Swap runs" aria-label="Swap runs" onClick={()=>choose(b,a)}><Icon name="swap"/></button>
        <Source side="B" takes={choices} value={b} choose={t=>choose(a,t)}/>
      </div>
      <section className="runs-navigation" ref={header} tabIndex={-1} aria-label="Step through the simulations">
        <div className="runs-tools">
          <strong>Call {at+1} / {rows.length}</strong>
          <button type="button" disabled={at===0} title="Previous pair" aria-label="Previous pair" onClick={()=>go(at-1)}><Icon name="back"/></button>
          <button type="button" disabled={at===last} aria-label="Next pair" title="Next pair" onClick={()=>go(at+1)}><Icon name="step" size={16}/>Step</button>
          {!manual&&last>0&&<>
            <button type="button" onClick={()=>{if(!playing&&at===last)seek(0);play(!playing);}}>
              <Icon name={playing?'pause':'play'} size={16}/>{playing?'Pause':at===last?'Replay':'Play'}
            </button>
            <select aria-label="Comparison speed" value={speed} onChange={e=>setSpeed(Number(e.currentTarget.value))}>
              {[0.5,1,1.5,2].map(s=><option key={s} value={s}>{s}×</option>)}
            </select>
          </>}
          <button type="button" onClick={()=>go(first)} disabled={first<0}>
            <Icon name="sequence" size={15}/>{first<0?'No differences':'First change · '+(first+1)}
          </button>
          <button type="button" onClick={()=>go(next)} disabled={next<0}>Next change<Icon name="next" size={15}/></button>
        </div>
        <div className="runs-strip" ref={strip}>
          {rows.map((r,i)=><button key={describe(r,i)} type="button" aria-current={at===i?'step':undefined}
            data-change={!!r.changes.length} title={describe(r,i)} aria-label={describe(r,i)}
            onClick={()=>go(i)}>
            <b>{i+1}</b> <span>{r.changes[0]?labels[r.changes[0]]:'Match'}</span>
          </button>)}
        </div>
      </section>
      <div className="runs-caption" role="status" aria-atomic="true">
        <b>#{at+1} · {row.changes.length?row.changes.map(k=>labels[k]).join(' + '):'Match'}</b>
        <span>{row.caption}{first<0?' Try changing B below the diagrams.':''}</span>
      </div>
      <div className="runs-quick">
        <Quick side="A" item={row.left} model={program.model}/>
        <Quick side="B" item={row.right} model={program.model}/>
        <button type="button" className="text-link" onClick={()=>jump(controls.current)}>
          <Icon name="down" size={15}/>{row.right?'Change B':'Lab controls'}
        </button>
      </div>
      <div className="runs-boards">
        <Board side="A" take={a} moment={row.left} program={program} index={at} locate={locate}/>
        <Board side="B" take={b} moment={row.right} program={program} index={at} locate={locate}/>
      </div>
      <section ref={controls} tabIndex={-1} aria-label="Change simulation B">
      {row.right?<Change program={program} moment={row.right} index={at} change={change}/>:
        <p>Choose an earlier pair or swap runs to change this call.</p>}
      {issue&&<p role="alert" className="warning">{issue}</p>}
      </section>
      <div className="runs-tools">
        <button type="button" className="primary" disabled={current} onClick={()=>{play(false);confirm('load');}}>
          <Icon name="code" size={16}/>{current?'B is in the editor':'Load B'}
        </button>
        {sample&&<button type="button" onClick={()=>{
          remember(undefined);choose(a===sample||a.name==='Pinned'?initialA:a,b===sample||b.name==='Pinned'?initialB:b);
        }}><Icon name="reset" size={15}/>Reset experiment</button>}
        <button type="button" className="runs-back" onClick={()=>jump(header.current)}><Icon name="up" size={16}/>See results</button>
        <button type="button" onClick={close}>Back to lab</button>
        {!!recent?.length&&<button type="button" onClick={()=>{play(false);confirm('clear');}}>
          Clear recent runs · {recent.length}</button>}
      </div>
      <small>Preview only · no goal credit. The last {savedRunCount} distinct runs stay in this tab. The state includes internal model flags as well as the values in the diagrams.</small>
      <details><summary>Goal and assumptions</summary><p>{program.goal}</p><p>{program.assumption}</p></details>
    </div>
    {action==='load'&&<Confirm title="Load B in editor" message={'Replace the editor with '+title(b)+'? Undo will restore your draft. Simulate to check the goal.'}
      cancel={()=>confirm(undefined)} accept={()=>load(b)}/>}
    {action==='clear'&&<Confirm title="Clear recent runs" message="Remove the comparisons for this lab and return to the editor? Your draft, undo history and goal credit will stay."
      cancel={()=>confirm(undefined)} accept={()=>{dispatch({type:'clear-lab-runs',id:program.id});close();}}/>}
  </Dialog>;
}
