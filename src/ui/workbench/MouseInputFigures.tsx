import { useState } from 'react';
import { type Point, signed, pair, contains } from '../../domain/display-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { pointerlabResult, clickGaps, panelArea, prepared, targetResults, targets, toClient, trackFlags, visit } from '../../domain/pointerlab-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/pointerlab-figures.css';

type Picture=Drawing<'pointerlab'>;
type Chosen={chosen:0|1|2};
function ValueSlide({name,value,min=0,max,change,step=1,unit=''}:{
  name:string;value:number;min?:number;max:number;step?:number;unit?:string;change:(value:number)=>void;
}){
  return <label className="mouse-slide">
    <span>{name}</span>
    <input aria-label={name} type="range" min={min} max={max} step={step} value={value}
      aria-valuetext={signed(value)+unit} onChange={e=>change(e.currentTarget.valueAsNumber)}/>
    <b>{signed(value)+unit}</b>
  </label>;
}

type Space=keyof typeof prepared;
function PointPicker({chosen,space}:Chosen&{space:Space}){
  const initial=prepared[space][chosen];
  const [pt,setPoint]=useState<Point>(initial);
  const local=space==='targets';
  const box=local?{x:0,y:0,width:120,height:80}:{x:-80,y:0,width:320,height:150};
  const endX=box.x+box.width-1,endY=box.height-1;
  function place(event:React.PointerEvent<SVGSVGElement>){
    const transform=event.currentTarget.getScreenCTM();
    if(!transform)return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
    setPoint({x:Math.min(endX,Math.max(box.x,Math.round(p.x))),y:Math.min(endY,Math.max(0,Math.round(p.y)))});
  }
  const owner=targets.find(t=>contains(t,pt));
  const converted=toClient(pt);
  const inside=contains(panelArea,pt);
  return <>
    <div className="mouse-plane" data-client={local}>
      <svg viewBox={local?'-3 -3 126 86':'-88 -8 336 166'} aria-hidden="true"
        onPointerDown={e=>{if(e.button===0){e.currentTarget.setPointerCapture(e.pointerId);place(e);}}}
        onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))place(e);}}>
        {local?<><rect {...box}/>
          {targets.map(t=><g key={t.name}>
            <rect x={t.x} y={t.y} width={t.width} height={t.height} data-hit={owner===t}/>
            <text x={t.x+25} y={t.y+23}>{t.name}</text>
          </g>)}
          <path className="mouse-exclusive" d="M10 50H110V10M60 10V50"/>
          <text x={60} y={69}>x = 60</text>
        </>:<>
          <rect x={-80} width={80} height={150} data-hit={pt.x<0}/>
          <rect width={240} height={150} data-hit={pt.x>=0}/>
          <rect {...panelArea} className="mouse-client-box" data-hit={inside}/>
          <text x={-40} y={32}>Left</text>
          <text x={118} y={32}>Primary</text>
          <text x={160} y={106}>Client</text>
          {space==='offset'&&<path d={'M100 60H'+pt.x+'V'+pt.y} className="mouse-delta"/>}
        </>}
        <g className="mouse-pin" transform={'translate('+pt.x+','+pt.y+') scale('+(local?1:2)+')'}>
          <path d="M-8 0H8M0 -8V8"/><circle r={4}/><circle r={1.25}/>
        </g>
      </svg>
    </div>
    <div className="mouse-axis">
      <ValueSlide name="X" min={box.x} max={endX} value={pt.x} change={x=>setPoint({...pt,x})}/>
      <ValueSlide name="Y" max={endY} value={pt.y} change={y=>setPoint({...pt,y})}/>
      <button type="button" onClick={()=>setPoint(initial)}>Restore point</button>
    </div>
    {local?<Readout label={pair(pt)+' · '+targetResults(pt)}>
      {owner?'Inside '+owner.name+'. ':'Outside both buttons. '}The left and top edges count. The right and bottom edges are excluded.
    </Readout>:space==='offset'?<Readout label={'Client '+pair(converted)}>
      {'Screen '+pair(pt)+' minus (100, 60). '+(inside?'Inside':'Outside')+' the client area.'}
    </Readout>:<Readout label={'Screen '+pair(pt)}>
      {pt.x<0?'Left display. A negative x value places the point left of the origin.':inside?'Primary display. The coordinates still use the screen origin inside the window.':'Primary display. Its upper-left corner is the screen origin.'}
    </Readout>}
  </>;
}
function Cursor({chosen}:Chosen){return <PointPicker chosen={chosen} space="cursor"/>;}
function Offset({chosen}:Chosen){return <PointPicker chosen={chosen} space="offset"/>;}
function Targets({chosen}:Chosen){return <PointPicker chosen={chosen} space="targets"/>;}
function Timing({chosen}:Chosen){
  const [gap,setGap]=useState<number>(clickGaps[chosen]);
  const [mode,setMode]=useState(0);
  const qualifies=gap<=500&&mode===0;
  return <>
    <div className="mouse-gap" aria-hidden="true">
      <div><span style={{width:gap/10+'%'}}/></div>
      <small>0</small><small>500 ms</small><small>1 s</small>
    </div>
    <ValueSlide name="Gap" min={100} max={1000} step={10} value={gap} change={setGap} unit=" ms"/>
    <ExploreOptions title="Window class" labels={['CS_DBLCLKS','No style']} active={mode} choose={setMode}/>
    <div className="mouse-events" aria-hidden="true">
      {['First press','First release','Second press','Second release'].map((phase,i)=>
        <span key={phase} data-hit={i===2}><small>{i+1}</small><b>{i%2?'Up':i===2&&qualifies?'Double':'Down'}</b></span>)}
    </div>
    <Readout label={qualifies?'WM_LBUTTONDBLCLK':'WM_LBUTTONDOWN'}>
      {gap>500?'The gap exceeds the limit. ':mode?'Within the time limit. The class lacks CS_DBLCLKS. ':'The time and the class both qualify. '}
      The third message represents the second press.
    </Readout>
  </>;
}
function Tracking({chosen}:Chosen){
  const [duration,change]=useState(600);
  const flags=trackFlags[chosen];
  const {hover,leave,result}=visit(flags,duration);
  return <>
    <div className="mouse-gap" aria-hidden="true">
      <div><span style={{width:duration/8+'%'}}/></div>
      <small>Entry</small><small>400 ms</small><small>800 ms</small>
    </div>
    <ValueSlide name="Stay" min={50} max={800} step={50} unit=" ms" value={duration} change={change}/>
    <div className="mouse-events" aria-hidden="true">
      <span data-hit={hover}><small>Hover</small><b>{hover?'400 ms':flags&1?'Too brief':'Off'}</b></span>
      <span data-hit={leave}><small>Leave</small><b>{leave?duration+' ms':'Off'}</b></span>
    </div>
    <Readout label={result}>{hover?'WM_MOUSEHOVER ends hover tracking. ':flags&1?'The pointer left before 400 ms. ':'Hover was off. '}
      {leave?'WM_MOUSELEAVE ends all tracking.':'No leave request was made.'}
    </Readout>
  </>;
}

export function MouseInputFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'cursor':return <Cursor chosen={chosen}/>;
      case 'offset':return <Offset chosen={chosen}/>;
      case 'targets':return <Targets chosen={chosen}/>;
      case 'timing':return <Timing chosen={chosen}/>;
      case 'tracking':return <Tracking chosen={chosen}/>;
    }
  }
  return <Probe summary={pointerlabResult(picture)??''}>{panel()}</Probe>;
}
