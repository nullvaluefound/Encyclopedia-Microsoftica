import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { displayResult, type Point, type Rectangle, screens, bounds, client, points, placements, gap, signed, rightEdge, bottomEdge, pair, toScreen, locate, cover, panel } from '../../domain/display-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/display-figures.css';

type Picture=Drawing<'display'>;
type Chosen={chosen:0|1|2};
type DesktopProps={
  active:readonly string[]; point?:Point; windowBox?:Rectangle; showWork?:boolean;
  workPanel?:Rectangle; onMove?:(pt:Point)=>void; marker?:'left'|'top'|'width'|undefined;
};
function Desktop({active,point,windowBox,workPanel,showWork,onMove,marker}:DesktopProps){
  function draw(event:React.PointerEvent<SVGSVGElement>){
    if(!onMove)return;
    const transform=event.currentTarget.getScreenCTM();
    if(!transform)return;
    const pt=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
    onMove({x:Math.round(pt.x),y:Math.round(pt.y)});
  }
  return <div className="extended-desktop" data-editable={!!onMove}>
    <svg viewBox="-1390 -650 3100 1660" aria-hidden="true"
      onPointerDown={e=>{
        if(!onMove||e.button!==0)return;
        e.currentTarget.setPointerCapture(e.pointerId);
        draw(e);
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))draw(e);}}>
      <rect {...bounds} className="screen-border"/>
      {screens.map(s=><g key={s.id} data-highlight={active.includes(s.id)}>
        <rect x={s.x} y={s.y} width={s.width} height={s.height} className="screen-body"/>
        {showWork&&<rect {...s.work} className="screen-work"/>}
      </g>)}
      {marker&&<path className="screen-metric"
        d={marker==='left'?'M-1280 -540V900':marker==='top'?'M-1280 -540H1600':'M-1280 900H1600M-1280 826V974M1600 826V974'}/>}
      <path d="M-1280 0H1600 M0 -540V900" className="screen-axes"/>
      {windowBox&&<rect {...windowBox} className="screen-placement"/>}
      {workPanel&&<rect {...workPanel} className="screen-placement"/>}
      {screens.map(s=><text key={s.id} x={s.x+s.width/2} y={s.y+s.height/2+60}
        data-picked={active.includes(s.id)}>{s.id}</text>)}
      {point&&<g transform={`translate(${point.x} ${point.y})`} className="screen-pin">
        <circle r={76}/><circle r={36}/>
      </g>}
    </svg>
  </div>;
}

function Coordinates({point,limits,update,reset}:{point:Point;limits:Rectangle;update(pt:Point):void;reset():void}){
  return <>
    <div className="screen-sliders">
      {(['x','y'] as const).map(k=><label key={k}><b>{k.toUpperCase()} · {signed(point[k])}</b>
        <input aria-label={'Probe '+k} type="range" min={limits[k]}
          max={k==='x'?rightEdge(limits)-1:bottomEdge(limits)-1} value={point[k]}
          onChange={e=>update({...point,[k]:e.target.valueAsNumber})}/>
      </label>)}
    </div>
    <small>Drag in the diagram or adjust a slider. The code and its result stay unchanged.</small>
    <button type="button" onClick={reset}>Restore example</button>
  </>;
}
function bounded(pt:Point,limits:Rectangle){
  return {x:Math.max(limits.x,Math.min(rightEdge(limits)-1,pt.x)),y:Math.max(limits.y,Math.min(bottomEdge(limits)-1,pt.y))};
}

function Bounds({chosen}:Chosen){
  const [at,choose]=useState<number>(chosen);
  const item=(['left','top','width'] as const)[at];
  return <>
    <Desktop active={at===0?['B']:at===1?['C']:['A','B']} marker={item}/>
    <ExploreOptions title="Inspect a desktop measurement" labels={['Left edge','Top edge','Full width']} active={at} choose={choose}/>
    <Readout label={['x = −1280 px','y = −540 px','1600 − (−1280) = 2880 px'][at]}>
      {['B supplies the left edge. A begins 1280 pixels to its right.','C reaches 540 pixels above the primary origin.',
        'The span reaches from the left edge of B to the right edge of A.'][at]}
    </Readout>
  </>;
}

function Client({chosen}:Chosen){
  const [local,change]=useState<Point>(points[chosen]);
  const point=toScreen(local);
  const id=locate(point,0).direct?.id;
  const size={x:0,y:0,width:client.width,height:client.height};
  return <>
    <Desktop point={point} windowBox={client} active={id?[id]:[]} onMove={p=>change(bounded({x:p.x-client.x,y:p.y-client.y},size))}/>
    <Readout label={'Screen '+pair(point)+' · '+id}>
      Client {pair(local)} + origin {pair(client)}. The sliders measure local offsets.
    </Readout>
    <Coordinates point={local} limits={size} update={change} reset={()=>change(points[chosen])}/>
  </>;
}

function PointLookup({chosen}:Chosen){
  const [point,set]=useState<Point>(gap);
  const {direct,matches,distances}=locate(point,chosen);
  return <>
    <Desktop active={matches.map(s=>s.id)} point={point} onMove={p=>set(bounded(p,bounds))}/>
    <Readout label={pair(point)+' · '+(direct?'Inside '+direct.id:matches.length>1?'Distance tie':matches[0]?'Fallback to '+matches[0].id:'NULL')}>
      {direct?'A containing screen takes priority over any fallback.':matches.length>1?'The model leaves equal distances unresolved.':
      'No screen contains the point. Policy · '+['no fallback','use primary','use nearest'][chosen]+'.'}
    </Readout>
    <div className="figure-facts">{screens.map((s,i)=>
      <div key={s.id} data-active={matches.includes(s)}><span>Distance to {s.id}</span><b>{Math.round(distances[i]??0)} px</b></div>)}</div>
    <small>Geometric distances to the rectangle edges, rounded to the nearest pixel. A shared edge can have distance zero.</small>
    <Coordinates point={point} limits={bounds} update={set} reset={()=>set(gap)}/>
  </>;
}
function Area({chosen}:Chosen){
  const [point,set]=useState<Point>(placements[chosen]);
  const box={...point,width:400,height:200};
  const {areas,winners,max}=cover(box);
  const limits={...bounds,width:bounds.width-box.width+1,height:bounds.height-box.height+1};
  return <>
    <Desktop active={winners.map(s=>s.id)} windowBox={box}
      onMove={p=>set(bounded({x:p.x-200,y:p.y-100},limits))}/>
    <Readout label={max?winners.length===1?'Most overlap · '+winners[0]?.id:'Equal largest areas':'NULL · empty intersection'}>
      The 400 × 200 rectangle starts at {pair(point)}. {winners.length>1?'The model leaves a tie unresolved.':'Compare each visible area.'}
    </Readout>
    <div className="figure-facts">{screens.map((s,i)=>
      <div key={s.id} data-active={winners.includes(s)}><span>Display {s.id}</span><b>{areas[i]} px²</b></div>)}</div>
    <Coordinates point={point} limits={limits} update={set} reset={()=>set(placements[chosen])}/>
  </>;
}
function Work({chosen}:Chosen){
  const [at,choose]=useState<number>(chosen);
  const s=screens[at]??screens[0];
  const corner=panel(s.work);
  return <>
    <Desktop active={[s.id]} workPanel={corner} showWork/>
    <ExploreOptions title="Compare usable areas" labels={['Screen A','Screen B','Screen C']} active={at} choose={choose}/>
    <div className="figure-facts">{[s,s.work].map((r,i)=>
      <div key={i?'work':'display'} data-active={i===1}>
        <span>{i?'rcWork':'rcMonitor'}</span><b>{r.width} × {r.height}</b>
      </div>)}</div>
    <Readout label={'Panel origin '+pair(corner)}>
      Start with the usable corner {pair({x:rightEdge(s.work),y:bottomEdge(s.work)})}. Subtract 240 from x and 120 from y.
    </Readout>
  </>;
}

export function DisplayFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'bounds':return <Bounds chosen={chosen}/>;
      case 'client':return <Client chosen={chosen}/>;
      case 'point':return <PointLookup chosen={chosen}/>;
      case 'rect':return <Area chosen={chosen}/>;
      case 'work':return <Work chosen={chosen}/>;
    }
  }
  return <Probe summary={displayResult(picture)??''}>{panel()}</Probe>;
}
