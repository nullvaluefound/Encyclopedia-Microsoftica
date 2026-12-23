import {ActivityLink} from './ActivityLink';
import {useContext,useEffect,useId,useMemo,useRef,useState,type MouseEvent} from 'react';
import {drawings,gridMax,moveCursor,nearestPoint,origin,penInstruction,penLabel,penTranslation,putPenCall,showPoint,
  type PenAction} from '../../application/pen-board.ts';
import {afterRevision,type Direction} from '../../application/program-history.ts';
import type {EditorProps} from '../../application/ports.ts';
import {labLanguages,type Program} from '../../domain/content/catalog-schema.ts';
import {listing,maxCalls,runProgram,type Point,type ProgramFrame} from '../../domain/simulation/program.ts';
import {byteLimit,type Language,type Range} from '../../domain/simulation/recognizer.ts';
import {useBench} from './session';
import {Programs} from './ProgramButton';
import {PlainProgram} from './PlainProgram';
import {EditorSlot,useEditorSlot} from './EditorSlot';
import {Icon} from './Icon';
import {dialogOpener} from './focus';
import '../styles/pen-board.css';

const names={c:'C/C++',csharp:'C#',rust:'Rust',python:'Python',powershell:'PowerShell'};
const values=Array.from({length:gridMax+1},(_,i)=>i);
const scale=(n:number)=>20+n*40;
const tools={move:'Move',line:'Line',position:'Read position'};
const description='Edit GDI calls. The drawing updates as you type. Ctrl or Command Enter checks the triangle goal. Tab leaves the editor.';

type Props={initial?:Language;edited?():void;back?():void};

function PenPlot({frame,preview}:{frame:ProgramFrame|undefined;preview?:{prior:Point;ghost:Point;tool:PenAction}|undefined}){
  const {prior,ghost,tool}=preview??{};
  const from=frame?.before.pen??origin;
  const here=frame?.after.pen??origin;
  const x=scale(here.x),y=scale(here.y);
  const occurrences=new Map<string,number>();
  const lines=(frame?.after.drawing??[]).map(segment=>{
    const id=showPoint(segment.from)+' to '+showPoint(segment.to);
    const ordinal=1+(occurrences.get(id)??0);
    occurrences.set(id,ordinal);
    return {...segment,key:id+' #'+ordinal};
  });
  const end=frame?.step.op;
  const arrow=(p:Point)=>'translate('+scale(p.x)+' '+scale(p.y)+')';
  return <svg viewBox="0 0 360 360" fill="none" stroke="currentColor" aria-hidden="true">
    {values.map(n=><path key={n} className="pb-axis" d={'M20 '+scale(n)+'H340M'+scale(n)+' 20V340'}/>)}
    {values.flatMap(a=>values.map(b=><circle key={a*9+b} className="pb-dot" cx={scale(a)} cy={scale(b)} r="1.7"/>))}
    {lines.map(({from:a,to:b,key},i)=><line key={key}
      data-active={end==='line'&&i===lines.length-1} className="pb-stroke" pathLength="1"
      x1={scale(a.x)} x2={scale(b.x)} y1={scale(a.y)} y2={scale(b.y)}/>)}
    {lines.map(({from:a,key})=><circle key={key} cx={scale(a.x)} cy={scale(a.y)}
      className="pb-joint" r="4.5"/>)}
    {end==='move'&&<path className="pb-lift" d={'M'+scale(from.x)+' '+scale(from.y)+'L'+x+' '+y}/>}
    <g transform={arrow(here)} className="pb-tip">
      <circle className="pb-halo" r="14"/><circle r="7"/><circle r="2.3" fill="currentColor"/>
      <g transform={here.x===8?'scale(-1 1)':undefined}>
        <path transform={here.y===0?'scale(1 -1)':undefined} d="M7-7l3-11 14-14 8 8L18-10zM10-18l8 8m3-19 8 8"/>
      </g>
    </g>
    {ghost&&<>
      {tool==='line'&&prior&&<path className="pb-ghost" d={'M'+scale(prior.x)+' '+scale(prior.y)+'L'+scale(ghost.x)+' '+scale(ghost.y)}/>}
      <path className="pb-aim" d="M-12-6v-6h6m12 0h6v6m0 12v6H6m-12 0h-6V6" transform={arrow(ghost)}/>
    </>}
  </svg>;
}

function PenGrid({frame,cursor,setCursor,point,tool,blocked,prior}:{
  frame:ProgramFrame|undefined;cursor:Point;setCursor(p:Point):void;point(p:Point):void;
  tool:PenAction;blocked:boolean;prior:Point;
}){
  const hint=useId();
  const [hover,aim]=useState<Point>();
  const [keyboard,typing]=useState(false);
  const ghost=!blocked&&(hover??(keyboard?cursor:undefined));
  function read(e:MouseEvent<HTMLButtonElement>){
    const box=e.currentTarget.getBoundingClientRect();
    return nearestPoint(e.clientX-box.left,e.clientY-box.top,box.width,box.height);
  }
  return <div className="pb-grid">
    <span className="pb-horizontal" aria-hidden="true">{values.map(n=><span key={n}>{n}</span>)}</span>
    <span className="pb-vertical" aria-hidden="true">{values.map(n=><span key={n}>{n}</span>)}</span>
    <button className="pb-draw" type="button" aria-label={'Drawing grid · '+tools[tool]+' at '+showPoint(cursor)}
      aria-disabled={blocked} aria-describedby={hint}
      onMouseLeave={()=>aim(undefined)}
      onPointerMove={e=>{if(e.pointerType!=='touch'){aim(read(e));typing(false);}}}
      onBlur={()=>typing(false)} onFocus={e=>typing(e.currentTarget.matches(':focus-visible'))}
      onKeyDown={e=>{
        if(e.altKey||e.ctrlKey||e.metaKey)return;
        const next=moveCursor(cursor,e.key);
        if(!next)return;
        e.preventDefault();aim(undefined);typing(true);setCursor(next);
      }}
      onClick={e=>{
        if(blocked)return;
        const next=e.detail===0?cursor:read(e);
        if(next){aim(undefined);setCursor(next);point(next);}
      }}>
      <PenPlot frame={frame} preview={ghost?{prior,ghost,tool}:undefined}/>
    </button>
    <span className="pb-coordinate" aria-hidden="true">
      <b>{frame?frame.call.name+' '+showPoint(frame.after.pen):'Origin (0, 0)'}</b>
      <span>{ghost?showPoint(ghost):'X → Y ↓'}</span>
    </span>
    <span id={hint} className="sr">Arrows move the cursor. Press Enter or Space to place a point. You can also select X and Y below.</span>
  </div>;
}

export default function PenLab(props:Props){
  const {atlas}=useBench();
  const program=atlas.directory.catalog?.programs.find(p=>p.model==='pen');
  if(!program)return <p role="alert">The GDI program is unavailable.</p>;
  return <Board {...props} program={program}/>;
}

function Board({program,initial,edited,back}:Props&{program:Program}){
  const {state,atlas,dispatch,current,env}=useBench();
  const programs=useContext(Programs);
  const draft=state.programDrafts[program.id];
  const language=draft?.language??initial??atlas.example(current.exampleId).language;
  const starter=listing(program,language,program.starter);
  const text=draft?.text??starter;
  const slot=useEditorSlot();
  const [tool,select]=useState<PenAction>(()=>text.trim()?'line':'move');
  const [cursor,pick]=useState<Point>({x:1,y:7});
  const [at,seek]=useState<number>();
  const [replacing,replace]=useState(false);
  const [jump,move]=useState<Range|null>(null);
  const [notice,warn]=useState('');
  const [checked,mark]=useState(false);
  const [playing,play]=useState(false);
  const [speed,rate]=useState(1);
  const grid=useRef<HTMLElement>(null);
  const code=useRef<HTMLElement>(null);
  const run=useMemo(()=>runProgram(program,language,text,atlas.directory.digest),[program,language,text,atlas.directory.digest]);
  const empty=!run.ok&&run.error.code==='EMPTY';
  const issue=!run.ok&&!empty?run.error:undefined;
  const frames=run.ok?run.timeline:[];
  const count=frames.length;
  const index=Math.max(-1,Math.min(at??count-1,count-1));
  const frame=frames[index];
  const last=index===count-1;
  const replaceCall=replacing&&!!frame;
  const full=count===maxCalls&&!replaceCall;
  const blocked=!!issue||full;
  const manual=state.reduced||state.discrete||!!state.study.preferences?.reduceMotion;
  const pen=(replaceCall?frame?.before:frames.at(-1)?.after)?.pen??origin;
  const segments=frame?.after.drawing.length??0;
  const alert=issue?'Line '+issue.line+' · '+issue.message+' '+issue.action:notice;
  const saved=state.study.programGoals?.['workflow.'+program.id];
  const refs=[...new Set([...program.calls.flatMap(c=>c.sources),'gdimap'])];

  function reset(){
    play(false);warn('');replace(false);seek(undefined);mark(false);move(null);
  }
  function edit(value:string,next=language){
    if(byteLimit(value)!==value.length){warn('The limit is 16 KiB. Your previous drawing is intact.');return;}
    reset();
    if(value===text&&next===language)return;
    edited?.();
    dispatch({type:'program-edit',id:program.id,language:next,text:value,initialLanguage:language});
  }
  function revert(direction:Direction,focus=false){
    const take=(direction==='undo'?draft?.past:draft?.future)?.at(-1);
    if(!take)return;
    reset();edited?.();
    if(focus)move(afterRevision(text,take.text));
    select(take.text.trim()?'line':'move');
    dispatch({type:'program-history',id:program.id,direction});
  }
  function switchLanguage(next:Language){
    if(next===language)return;
    if(empty){edit(text,next);return;}
    if(!run.ok)return;
    const value=penTranslation(program,next,run.ir.commands);
    if(value===undefined){warn('This program is too long in '+names[next]+'. Your draft is unchanged.');return;}
    edit(value,next);seek(index);
  }
  function put(action:PenAction,p:Point){
    if(blocked)return;
    const change=putPenCall(program,language,text,penInstruction(action,p),replaceCall?index:undefined);
    if('problem' in change){warn(change.problem);return;}
    edit(change.text);seek(change.at);select('line');
  }
  function check(){
    play(false);
    if(!run.ok){
      if(issue)move({...issue});
      return;
    }
    seek(undefined);mark(true);replace(false);
    dispatch({type:'program-check',id:program.id,language});
  }
  function step(n:number){
    play(false);seek(Math.min(count-1,Math.max(-1,n)));
    warn('');move(null);replace(false);
  }
  function example(value:string){
    edit(value);select(value?'line':'move');
  }
  function point(p:Point){
    play(false);pick(p);
  }
  function show(element:HTMLElement|null){
    play(false);element?.focus({preventScroll:true});element?.scrollIntoView({block:'start'});
  }
  useEffect(()=>{
    if(!playing)return;
    if(manual||last||document.hidden){play(false);return;}
    return env.later(()=>seek(index+1),1500/speed);
  },[index,last,manual,playing,speed,env]);
  useEffect(()=>{
    function hidden(){if(document.hidden)play(false);}
    document.addEventListener('visibilitychange',hidden);
    return ()=>document.removeEventListener('visibilitychange',hidden);
  },[]);

  const options:EditorProps={
    text,language,description,label:'Drawing code',revision:0,issue:alert,
    jump,issueRange:issue,followLine:issue?.line??frame?.range.line,highlight:frame?.range??null,
    change:value=>edit(value),rejectSize:()=>warn('Code must fit in 16 KiB. Your last edit is intact.'),
    locate(){},
  };

  const result=checked&&last&&run.ok?(run.won?'Goal reached. The final call reads the triangle’s starting point.':
    'Try three connected sides, then read the position where you started.'):'';
  return <div className="pen-board" data-static={!!manual}>
      <ActivityLink to={{type:'experiment',id:'pen'}} pause={()=>play(false)}/>
    <section className="pb-column" tabIndex={-1} ref={grid} aria-label="GDI drawing">
      <div className="pb-row pb-top">
        <strong><Icon name="pen" size={17}/>GDI pen</strong>
        <button type="button" className="pb-switch" onClick={()=>show(code.current)}>Code<Icon name="down" size={14}/></button>
        <select value={text===starter?'Starter':empty?'Blank':
          drawings.find(row=>listing(program,language,row.calls)===text)?.name??'Custom'}
          aria-label="Drawing example" onChange={e=>{
            const key=e.currentTarget.value;
            const shape=drawings.find(row=>row.name===key);
            example(shape?listing(program,language,shape.calls):key==='Starter'?starter:'');
          }}>
          <option disabled value="Custom">My drawing</option>
          <option>Blank</option><option>Starter</option>
          {drawings.map(row=><option key={row.name}>{row.name}</option>)}
        </select>
      </div>
      <div className="pb-canvas">
        <PenGrid frame={frame} cursor={cursor} tool={tool} blocked={blocked} prior={pen}
          setCursor={point} point={p=>put(tool,p)}/>
      </div>
      <fieldset aria-label="Drawing playback" className="pb-row pb-play">
        <button type="button" disabled={!count} onClick={()=>step(-1)} aria-label="Restart drawing" title="Restart drawing"><Icon name="reset" size={16}/></button>
        <button type="button" aria-disabled={!frame} onClick={()=>{if(frame)step(index-1);}} title="Previous step" aria-label="Previous step"><Icon name="back" size={16}/></button>
        <button type="button" aria-disabled={last} onClick={()=>{if(!last)step(index+1);}}><Icon name="step" size={16}/>Step</button>
        {!manual&&<>
          <button type="button" className="primary" disabled={!count} onClick={()=>{
            if(!playing&&last)step(-1);
            replace(false);play(!playing);
          }}><Icon name={playing?'pause':'play'} size={14}/>{playing?'Pause':last?'Replay':'Play'}</button>
          <select aria-label="Drawing speed" value={speed} onChange={e=>rate(Number(e.currentTarget.value))}>
            {[0.5,1,2].map(n=><option key={n} value={n}>{n}×</option>)}
          </select>
        </>}
      </fieldset>
      <fieldset aria-label="Drawing tools" className="pb-row pb-tools">
        {(['move','line'] as const).map(key=><button type="button" key={key} disabled={blocked}
          aria-pressed={tool===key} onClick={()=>{play(false);select(key);}}>
          <Icon name={key==='move'?'conditional':'pen'} size={16}/>{tools[key]}</button>)}
        <button type="button" disabled={blocked} onClick={()=>put('position',cursor)}><Icon name="code" size={16}/>Read position</button>
      </fieldset>
      <div className="pb-row pb-coords">
        {(['x','y'] as const).map(key=><label key={key}>{key.toUpperCase()}
          <select disabled={blocked} value={cursor[key]} onChange={e=>point({...cursor,[key]:Number(e.target.value)})}>
            {values.map(n=><option key={n}>{n}</option>)}
          </select>
        </label>)}
        <button type="button" className="primary" disabled={blocked} onClick={()=>put(tool,cursor)}>
          {replaceCall?'Replace':'Place'} {showPoint(cursor)}</button>
      </div>
      <small>{issue?'Fix the code to use the grid.':full?'16 calls filled. Choose Replace step or edit the code.':
        (replaceCall?'Replacing line '+frame?.range.line+'. ':!last?'Appending after step '+count+'. ':'')+
        (tool==='line'?'Draw from '+showPoint(pen)+'. ':'Move without drawing. ')+'Tap the grid or use arrows and Enter.'}</small>
    </section>
    <section className="pb-column pb-code" aria-label="Edit the drawing" ref={code} tabIndex={-1}>
      <div className="pb-row">
        <select aria-label="Drawing language" value={language} disabled={!!issue}
          onChange={e=>switchLanguage(e.currentTarget.value as Language)}>
          {labLanguages.map(l=><option key={l} value={l}>{names[l]}</option>)}
        </select>
        <button type="button" title="Undo" aria-label="Undo" disabled={!draft?.past.length} onClick={()=>revert('undo')}>
          <Icon name="turn" size={16}/></button>
        <button type="button" title="Redo" aria-label="Redo" disabled={!draft?.future.length} onClick={()=>revert('redo')}>
          <Icon name="redo" size={16}/></button>
        <button type="button" className="pb-switch" onClick={()=>show(grid.current)}><Icon name="up" size={16}/>Grid</button>
        <b>{issue?'Fix code':count+' / '+maxCalls+' calls'}</b>
      </div>
      <div className="pb-source" onFocusCapture={e=>{play(false);slot.hold(e);}} onKeyDownCapture={e=>{
        if(!(e.ctrlKey||e.metaKey)||e.altKey||e.nativeEvent.isComposing)return;
        const key=e.key.toLowerCase();
        if(key==='z'||key==='y'){
          e.preventDefault();e.stopPropagation();revert(key==='y'||e.shiftKey?'redo':'undo',true);
        }else if(key==='enter'){
          e.preventDefault();e.stopPropagation();if(!e.repeat)check();
        }
      }}><EditorSlot slot={slot} options={options} Basic={PlainProgram} program/></div>
      {alert&&<p className="pb-error" role="alert">{alert}</p>}
      <div className="pb-row pb-pick">
        <select aria-label="Drawing step" value={index} disabled={!count}
          onChange={e=>step(Number(e.currentTarget.value))}>
          <option value="-1">Start · (0, 0)</option>
          {frames.map((item,i)=><option key={item.range.line} value={i}>{penLabel(item)}</option>)}
        </select>
        <button type="button" disabled={!frame} aria-pressed={replaceCall}
          onClick={()=>{
            play(false);replace(!replaceCall);
            if(frame&&!replaceCall){pick(frame.after.pen);select(frame.step.op==='move'?'move':'line');}
          }}>Replace step</button>
      </div>
      <div className="pb-readout" role="status" aria-atomic="true">
        {!issue&&<div className="pb-mini" aria-hidden="true"><PenPlot frame={frame}/></div>}
        <div><strong>{issue?'Waiting for valid calls':frame?frame.call.name:'Starting position'}</strong>
          {!issue&&<span>Step {index+1} / {count}</span>}</div>
        {!issue&&<>
          <b>{frame?.answer??showPoint(origin)} · {segments} {segments===1?'line':'lines'}</b>
          <p>{frame?frame.note:'Start at the origin. Move the pen to choose a new starting point.'}</p>
        </>}
        {result&&<p className={run.ok&&run.won?'pb-success':''}>{result}</p>}
      </div>
      <div className="pb-task">
        <div className="pb-row">
          <strong><Icon name={saved?'check':'compass'} size={16}/>{saved?'Goal met':'Triangle goal'}</strong>
          <button type="button" onClick={check} disabled={!count}>Check goal</button>
        </div>
        <p>{program.goal}</p>
      </div>
      <div className="pb-row pb-footer">
        {back?<button type="button" onClick={back}><Icon name="back" size={16}/>Back to program</button>:
          programs&&<button type="button" onClick={dialogOpener(()=>programs(program.id,undefined,language))}>
            <Icon name="code" size={16}/>Open pen program</button>}
        <small>Simulation only · Edits stay in this tab.</small>
      </div>
    </section>
    <details className="pb-limits" onToggle={()=>play(false)}>
      <summary>Drawing rules and references</summary>
      <p>{program.assumption} The top left is (0, 0). X increases rightward and Y downward. Each square magnifies a logical unit. The outline shows the route between positions. It does not simulate a display’s pixel coverage.</p>
      <p>The solid lines are your drawing. A dashed move shows the pen lifting. A dashed preview points to your next coordinate. Replace step rewrites one call and keeps later calls in order. Use Undo to reverse a drawing, edit or translation. Translations use the standard spacing for each language.</p>
      <p>The board and the multi-call lab use the same draft. Changing the example loads it into both. Only a successful goal check or completed solution in the program earns credit. No code runs.</p>
      <div>{refs.map(key=>{
        const src=atlas.directory.index.get('source.atlas.'+key);
        return src?.kind==='source'&&<a key={key} href={src.url} target="_blank" rel="noreferrer">
          <Icon name="source" size={15}/>{src.title}<span className="sr"> (opens in new tab)</span></a>;
      })}</div>
    </details>
  </div>;
}
