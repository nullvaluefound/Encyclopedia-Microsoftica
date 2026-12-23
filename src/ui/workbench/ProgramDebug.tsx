import {useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import type {Program} from '../../domain/content/catalog-schema.ts';
import type {Language,Range} from '../../domain/simulation/recognizer.ts';
import {formFor} from '../../domain/simulation/program.ts';
import {stopAfter,watchPath,type Run} from '../../application/program-watch.ts';
import {compareStatement} from '../../application/program-comparison.ts';
import {Dialog} from './Controls';
import {marked} from './Fragments';
import {ProgramScene} from './ProgramScene';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/program-debug.css';

const names={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
type Props={program:Program;language:Language;run:Run;start:number;close():void;edit(range:Range):void};

export function ProgramDebug({program,language,run,start,close,edit}:Props){
  const {state,env}=useBench();
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const path=useMemo(()=>watchPath(program,run),[program,run]);
  const count=run.timeline.length;
  const [at,seek]=useState(Math.max(0,Math.min(count,start)));
  const [stops,mark]=useState<number[]>([]);
  const [watch,choose]=useState(0);
  const [playing,play]=useState(false);
  const [speed,rate]=useState(1);
  const listing=useRef<HTMLOListElement>(null);
  const strip=useRef<HTMLDivElement>(null);
  const position=useRef<HTMLDivElement>(null);
  const source=useRef<HTMLButtonElement>(null);
  const current=run.timeline[at-1];
  const next=run.timeline[at];
  const field=path.fields[watch];
  const focus=next??current;
  const end=at>=count;
  const markedStop=stops.includes(at);
  const held=markedStop&&!playing;
  const following=stopAfter(at,count,stops);
  const back=field?.changes.filter(i=>i<=at).at(-1);
  const change=field?.changes.find(i=>i>at);
  const skipped=run.ranges.length-count;
  const stateLabel=end?(run.stopped?'Stopped':'End of program'):held?'Breakpoint':playing?'Playing':'Paused';
  const stepName=(n:number)=>n?'After line '+run.timeline[n-1]?.range.line:'Start';
  function go(n:number){
    play(false);
    seek(Math.min(count,Math.max(0,n)));
  }
  function breakpoint(i:number){
    play(false);
    mark(old=>old.includes(i)?old.filter(n=>n!==i):[...old,i]);
  }
  function jump(){
    const header=position.current;
    header?.focus({preventScroll:true});
    header?.scrollIntoView({block:'start'});
  }
  useEffect(()=>{
    if(!playing)return;
    if(end||manual||document.hidden){play(false);return;}
    return env.later(()=>{
      seek(at+1);
      if(at+1===following)play(false);
    },1650/speed);
  },[playing,at,following,manual,end,speed,env]);
  useEffect(()=>{
    const hide=()=>{if(document.hidden)play(false);};
    document.addEventListener('visibilitychange',hide);
    return ()=>document.removeEventListener('visibilitychange',hide);
  },[]);
  useLayoutEffect(()=>{
    const list=listing.current;
    const row=list?.querySelector<HTMLElement>('[data-focus=true]');
    if(list&&row){
      const offset=row.offsetTop;
      if(offset<list.scrollTop||offset+row.offsetHeight>list.scrollTop+list.clientHeight)
        list.scrollTop=offset-(list.clientHeight-row.offsetHeight)/2;
    }
    const rail=strip.current;
    const node=rail?.children.item(at);
    if(!node||!(node instanceof HTMLElement))return;
    if(rail&&field){
      const x=node.offsetLeft;
      if(x<rail.scrollLeft||x+node.offsetWidth>rail.scrollLeft+rail.clientWidth)
        rail.scrollLeft=x-(rail.clientWidth-node.offsetWidth)/2;
    }
  },[at,field]);
  if(!focus||!field)return null;
  const action=(n:number)=>run.timeline[n]?.range.line;
  const line=focus.range.line;
  return <Dialog title="Simulation debugger" close={close}>
    <div className="lab-debug">
      <div className="dbg-intro">
        <h3>{program.title} <span>· {names[language]}</span></h3>
        <small>Simulation only · Exploring here leaves your code and score unchanged.</small>
      </div>
      <div className="dbg-keypad" ref={position} tabIndex={-1}>
        <b>Step <span>{at}/{count}</span></b>
        <button type="button" aria-label="Restart debugging" title="Restart" onClick={()=>go(0)}><Icon name="reset" size={16}/></button>
        <button type="button" aria-label="Step back" title="Step back" aria-disabled={!at} onClick={()=>{if(at)go(at-1);}}><Icon name="back" size={16}/></button>
        <button type="button" className="primary" aria-disabled={end} onClick={()=>go(at+1)}><Icon name="step" size={16}/>Step</button>
        <button type="button" aria-disabled={end} title={following===count?'Continue to the end':'Continue to line '+action(following)}
          onClick={()=>go(following)}><Icon name="next" size={16}/>Continue</button>
        {!manual&&<>
          <button type="button" aria-disabled={end} onClick={()=>{if(!end)play(!playing);}}>
            <Icon name={playing?'pause':'play'} size={16}/>{playing?'Pause':'Play'}
          </button>
          <select aria-label="Debugger speed" value={speed} onChange={e=>rate(Number(e.target.value))}>
            {[0.5,1,1.5,2].map(v=><option key={v} value={v}>{v}×</option>)}
          </select>
        </>}
        <button type="button" className="dbg-jump" onClick={()=>{
          play(false);
          source.current?.focus({preventScroll:true});
          source.current?.scrollIntoView({block:'center'});
        }}>Calls<Icon name="down" size={15}/></button>
        <button type="button" className="text-link dbg-edit" onClick={()=>edit(focus.range)}>
          <Icon name="code" size={16}/>Edit line {line}
        </button>
      </div>
      <div className="dbg-live" role="status" aria-atomic="true" data-stop={held||end&&run.stopped}>
        <b>{stateLabel}</b>
        <span>{next?'Before line '+line:'Line '+line} · {focus.call.name}</span>
        <span>{field.name} · <b>{field.steps[at]}</b></span>
      </div>
      <div className="dbg-grid">
        <section className="dbg-source" aria-label="Program lines and breakpoints">
          <div className="bar">
            <h4><Icon name="terminal" size={17}/>Calls</h4>
            <button type="button" ref={source} className="text-link" aria-disabled={!stops.length}
              onClick={()=>{if(stops.length){play(false);mark([]);}}}>Clear breakpoints ({stops.length})</button>
          </div>
          <ol ref={listing}>
            {run.ir.commands.map((step,i)=>{
              const call=formFor(program,step.op);
              const range=run.ranges[i];
              if(!call||!range)return null;
              const n=range.line;
              const live=i<count;
              const focused=live&&n===line;
              const on=stops.includes(i);
              return <li key={n} data-focus={focused} data-skip={!live}>
                <button type="button" className="dbg-break" aria-pressed={on} disabled={!live}
                  aria-label={'Breakpoint before line '+n} onClick={()=>breakpoint(i)}
                  title={!live?'Unreachable call':(on?'Remove':'Set')+' breakpoint before line '+n}>
                  <i/>{n}
                </button>
                <button type="button" className="dbg-code" aria-current={focused?'step':undefined}
                  aria-label={(live?'Before line ':'Skipped line ')+n+' · '+call.name}
                  disabled={!live} onClick={()=>go(i)}>
                  <code>{marked(compareStatement(call,language,step.args))}</code>
                  {i<at?<small data-kind={run.timeline[i]?.kind}>{run.timeline[i]?.answer}</small>:
                    <small>{live?focused?'Next call':on?'Breakpoint':'Pending':'Skipped'}</small>}
                </button>
              </li>;
            })}
          </ol>
          <p>Select a line number to set a breakpoint. Select its code to inspect the state just before that call. Continue jumps to the next breakpoint or the end.</p>
          {skipped>0&&<p className="warning">The model stops on line {action(count-1)}. {skipped===1?'One later call is':skipped+' later calls are'} unreachable.</p>}
          <button type="button" className="text-link dbg-jump" onClick={jump}><Icon name="up" size={15}/>Back to controls</button>
        </section>
        <section className="dbg-state" aria-label="Model state">
          <div className="dbg-watch">
            <label>Watch
              <select aria-label="Watch value" value={watch} onChange={e=>{play(false);choose(Number(e.target.value));}}>
                {path.fields.map((f,i)=><option key={f.name} value={i}>{f.name}</option>)}
              </select>
            </label>
            <button type="button" title="Before the last change" aria-label="Before the last change" aria-disabled={!back}
              onClick={()=>{if(back)go(back-1);}}><Icon name="back" size={16}/></button>
            <button type="button" aria-disabled={!change} onClick={()=>{if(change)go(change);}}>
              Next change<Icon name="next" size={14}/>
            </button>
          </div>
          <div className="dbg-strip" ref={strip}>
            {field.steps.map((v,i)=>{
              const changed=field.changes.includes(i);
              const title=stepName(i)+' · '+field.name+' · '+v+(changed?' · Changed':'');
              return <button key={stepName(i)} type="button" title={title} aria-label={title}
                aria-current={i===at?'step':undefined} data-changed={changed} onClick={()=>go(i)}>
                <span>{i?'L'+action(i-1):'Start'} {changed?'Δ':''}</span><b>{v}</b>
              </button>;
            })}
          </div>
          <small>Δ marks a change in {field.name}. {change?
            'Next change follows line '+action(change-1)+'.':'No later change in this run.'}</small>
          <div className="dbg-outcome">
            <b>{current?'Line '+current.range.line+' · '+current.call.name:'Before the first call'}</b>
            {current?<><code data-kind={current.kind}>{current.answer}</code><p>{current.note}</p></>:
              <p>{program.description}</p>}
          </div>
          <ProgramScene frame={current} id={program.model} initial={path.initial}/>
          <table>
            <caption>{at?'Values at line '+action(at-1):'Initial values'}</caption>
            <thead><tr><th scope="col">Watch</th>{at>0&&<th scope="col">Before</th>}<th scope="col">{at?'After':'Value'}</th></tr></thead>
            <tbody>{path.fields.map((f,i)=><tr key={f.name} data-changed={f.changes.includes(at)}>
              <th scope="row"><button type="button" className="text-link" aria-pressed={i===watch}
                onClick={()=>{play(false);choose(i);}}>{f.name}</button></th>
              {at>0&&<td>{f.steps[at-1]}</td>}
              <td>{f.changes.includes(at)&&<span aria-label="Changed" role="img">Δ </span>}{f.steps[at]}</td>
            </tr>)}</tbody>
          </table>
          <button type="button" className="text-link" onClick={jump}><Icon name="up" size={15}/>Back to controls</button>
        </section>
      </div>
      <details><summary>About this simulation</summary>
        <p>{program.assumption}</p>
        <p>These values describe this exercise. Only the supported forms in the call palette are recognized. Blank lines keep their line numbers. Breakpoints and watch settings clear when this panel closes. Use Simulate program in the editor to check the goal.</p>
      </details>
    </div>
  </Dialog>;
}
