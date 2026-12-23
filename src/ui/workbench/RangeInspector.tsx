import { focusNextFrame } from './focus';
import { useMemo, useState, type MouseEvent, type KeyboardEvent } from 'react';
import { trial, type Trial } from '../../application/experiment.ts';
import { chart, inspection, interval, landmarks, type Bounds, type Metric } from '../../domain/measurement.ts';
import type { Lab } from '../../domain/content/catalog-schema.ts';
import { useBench } from './session';
import { Icon } from './Icon';
import '../styles/range.css';

const width=640,height=200;
type Props={curve:Metric;bounds:Bounds;parameter:string;value:number;initial:number;near:boolean;select(n:number):void};
function Plot({curve,bounds,parameter,value,initial,near,select}:Props){
  const series=useMemo(()=>chart(curve,bounds,near),[curve,bounds,near]);
  const {points,log,at,x,y,sampled}=series;
  const maxValue=series.top;
  const active=curve.value(value);
  const relative=(n:number)=>Math.round(n*100)/100;
  const px=(n:number)=>relative(x(n)*width);
  const py=(v:number)=>relative(y(v)*height);
  const plotted=points.map(({n,value:v},i)=>!i?'M0 '+py(v):sampled?' L'+px(n)+' '+py(v):' H'+px(n)+' V'+py(v)).join('');
  const anchor=initial>=bounds.min&&initial<=bounds.max?px(initial):undefined;
  function pick(e:MouseEvent<HTMLButtonElement>){
    if(!e.detail)return;
    const box=e.currentTarget.getBoundingClientRect();
    select(at((e.clientX-box.left)/box.width));
  }
  function step(e:KeyboardEvent<HTMLButtonElement>){
    const next=e.key==='End'?bounds.max:e.key==='Home'?bounds.min:
      e.key==='ArrowLeft'||e.key==='ArrowDown'?value-1:e.key==='ArrowRight'||e.key==='ArrowUp'?value+1:undefined;
    if(next!==undefined){
      e.preventDefault();
      select(Math.min(bounds.max,Math.max(bounds.min,next)));
    }
  }
  return <div className="range-plot">
    <div className="range-axis"><span>{curve.name}{curve.unit?' · '+curve.unit:''}</span>
      <b>{active} {curve.unit}</b><small>Scale 0–{maxValue}</small></div>
    <div className="range-canvas">
      <div className="range-y"><span>{maxValue}</span><span>0</span></div>
      <div>
        <button type="button" className="curve-plot" aria-label={'Inspect '+parameter+' on the chart'}
          aria-description="Click a position or use arrow keys. Enter returns to the original input or the left edge if outside this zoom."
          onKeyDown={step} onClick={e=>{if(e.detail)pick(e);else select(anchor===undefined?bounds.min:initial)}}>
          <svg viewBox={'0 0 '+width+' '+height} preserveAspectRatio="none" aria-hidden="true">
            {[0,1,2,3,4].map(i=><path key={i} className="range-grid" d={'M0 '+i*height/4+' H'+width+' M'+i*width/4+' 0 V'+height}/>)}
            <path className="curve-shade" d={plotted+' L'+width+' '+height+' H0 Z'}/>
            <path className="curve-line" d={plotted} data-sampled={sampled}/>
            {anchor!==undefined&&<path className="curve-baseline" d={'M'+anchor+' 0 V'+height}/>}
            <path className="curve-now" d={'M'+px(value)+' 0 V'+height+' M0 '+py(active)+' H'+width}/>
          </svg>
          <i style={{left:x(value)*100+'%',top:y(active)*100+'%'}}/>
        </button>
        <div className="range-axis"><span>{bounds.min}</span><span>{parameter}</span><span>{bounds.max}</span></div>
      </div>
    </div>
    <small>{log?'Log scale on input and log(1 + value) on output. ':''}
      {sampled?'The curve joins sample points. The selected value is exact for this model.':'Each step marks a whole input.'}
      {anchor!==undefined&&' The dashed line marks the original input.'}
    </small>
  </div>;
}

type Calculation=NonNullable<Lab['calculation']>;
function Reader({base,calc,lab,close}:{base:Trial;calc:Calculation;lab:Lab;close():void}){
  const {atlas,current,state,dispatch}=useBench();
  const initial=Number(base.value);
  const [value,choose]=useState(initial);
  const [center,zoom]=useState<number|null>(null);
  const [pending,edit]=useState<string|null>(null);
  const near=center!==null;
  const bounds=useMemo(()=>interval(calc,center??initial,near),[calc,initial,near,center]);
  const curve=useMemo(()=>inspection(calc,base.factor===undefined?undefined:Number(base.factor)),[calc,base.factor]);
  const scale=useMemo(()=>curve.log&&!near?chart(curve,bounds,false):null,[curve,bounds,near]);
  const points=landmarks(curve,calc);
  const sample=atlas.example(current.exampleId);
  const currentTrial=useMemo(()=>trial(atlas,sample,state.draft,String(value)),[atlas,sample,state.draft,value]);
  const valid=!!currentTrial&&pending===null;
  const original=curve.value(initial),picked=curve.value(value);
  function select(n:number){
    edit(null);
    if(n<bounds.min||n>bounds.max)zoom(n);
    choose(n);
  }
  function type(text:string){
    if(/^(0|[1-9][0-9]{0,7})$/.test(text)&&Number(text)>=calc.min&&Number(text)<=calc.max)select(Number(text));
    else edit(text);
  }
  function apply(){
    if(!valid||!currentTrial||value===initial)return;
    close();
    dispatch({type:'edit',text:currentTrial.text});
    dispatch({type:'simulate',validateOnly:false});
    focusNextFrame(()=>{
      const output=document.querySelector<HTMLElement>('#workpad .model-readout, #workpad .lab-output');
      output?.focus({preventScroll:true});
      output?.scrollIntoView({block:'nearest'});
    });
  }
  return <div className="range-inspector">
    <div className="range-caption">
      <span><b>{lab.call}</b> · {lab.parameter}{'factor'in calc?' · '+calc.factor.name+' '+base.factor:''}</span>
      <span>Simulation only</span>
    </div>
    <p>{curve.note}</p>
    <div className="range-views">
      <div>
        <Plot {...{curve,bounds,initial,value,near,select}} parameter={lab.parameter}/>
        <div className="range-scale">
          <button type="button" aria-label="Previous value" disabled={value===calc.min} onClick={()=>select(value-1)}>−</button>
          <input type="range" min={scale?0:bounds.min} max={scale?10000:bounds.max} aria-label={'Inspect '+lab.parameter}
            aria-valuetext={String(value)} value={scale?Math.round(scale.x(value)*10000):value}
            onKeyDown={event=>{
              const step=event.key==='ArrowRight'||event.key==='ArrowUp'?1:event.key==='ArrowLeft'||event.key==='ArrowDown'?-1:0;
              if(step){event.preventDefault();select(Math.max(calc.min,Math.min(calc.max,value+step)));}
            }}
            onChange={e=>{
              const n=e.currentTarget.valueAsNumber;
              select(scale?scale.at(n/10000):n);
            }}/>
          <button type="button" aria-label="Next value" disabled={value===calc.max} onClick={()=>select(value+1)}>+</button>
        </div>
        <div className="range-exact">
          <label>Input<input type="text" inputMode="numeric" maxLength={8} aria-invalid={pending!==null}
            value={pending??value} onChange={e=>type(e.currentTarget.value)} onKeyDown={e=>{
              if(e.key==='Escape'&&pending!==null){e.preventDefault();e.stopPropagation();edit(null);}
            }}/></label>
          {calc.max-calc.min>24&&<button type="button" aria-pressed={near} onClick={()=>zoom(near?null:value)}>
            <Icon name={near?'reset':'search'} size={15}/>{near?'Full range':'Zoom in'}
          </button>}
        </div>
        {pending!==null&&<p role="alert" className="warning">Enter a whole number from {calc.min} to {calc.max}. The marker stays at {value}.</p>}
      </div>
      <div>
        <fieldset className="range-stops"><legend>Points to compare</legend>
          {points.map(([n,label])=><button type="button" key={n} aria-pressed={n===value&&pending===null} onClick={()=>select(n)}>
            <span>{label}</span><b>{n}</b>
          </button>)}
        </fieldset>
        <div className="range-verdict" role="status" aria-atomic="true">
          <small>{curve.name} · {original} → {picked} {curve.unit}</small>
          {currentTrial?<><b>{currentTrial.status}</b><code>{currentTrial.output}</code>
            <span>{currentTrial.explanation}</span></>:<span>This input exceeds the draft limit. The original is unchanged.</span>}
        </div>
      </div>
    </div>
    <div className="range-commit">
      <button type="button" onClick={()=>{select(initial);zoom(null);}}>Original · {base.value}</button>
      <small>Your code changes only on apply.</small>
      <button type="button" className="primary" disabled={!valid||value===initial} onClick={apply}>
        <Icon name="code" size={16}/>Apply and simulate
      </button>
    </div>
  </div>;
}
export default function RangeInspector({close}:{close():void}){
  const {atlas,current,state}=useBench();
  const lab=atlas.chapter?.lab;
  const base=trial(atlas,atlas.example(current.exampleId),state.draft);
  return base&&lab?.calculation?<Reader {...{base,lab,close}} calc={lab.calculation}/>:
    <p role="alert">Validate the example to inspect this input range.</p>;
}
