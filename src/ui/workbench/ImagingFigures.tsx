import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { bitmapviewResult, type Pixel, type Extent, type Region, original, stages, angles, zoomBy, crops, frames, sun, orientedSize, turnPixel, undoTurn, toSource, containsPixel, fromCrop, factorSize, position, pictureSize, swatch } from '../../domain/bitmapview-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/bitmapview-figures.css';

type Picture=Drawing<'bitmapview'>;
type Chosen={chosen:0|1|2};
const same=(a:Pixel,b:Pixel)=>a.x===b.x&&a.y===b.y;
function Tile({width,height,title,probe,origin,frame=1,area,onChange}:Extent&{
  title:string;probe?:Pixel;origin?:(p:Pixel)=>Pixel;frame?:0|1|2;area?:Region;onChange?:(p:Pixel)=>void;
}){
  function move(event:React.PointerEvent<SVGSVGElement>){
    const transform=event.currentTarget.getScreenCTM();
    if(!transform||!onChange)return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
    onChange({x:Math.max(0,Math.min(width-1,Math.floor(p.x))),y:Math.max(0,Math.min(height-1,Math.floor(p.y)))});
  }
  return <div className="wic-tile">
    <span>{title} · {pictureSize({width,height})}</span>
    <svg viewBox={'0 0 '+width+' '+height} aria-hidden="true" data-pick={!!onChange}
      onPointerDown={e=>{
        if(onChange&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);move(e);}
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e);}}>
      {Array.from({length:width*height},(_,i)=>{
        const x=i%width,y=Math.floor(i/width);
        const pixel=origin?.({x,y})??{x,y};
        const key=swatch(pixel,frame);
        return <g key={x+','+y} transform={'translate('+x+' '+y+')'}>
          <rect width="1" height="1" data-tone={key} stroke="var(--bench)" strokeWidth=".035"/>
          {key==='sun'&&<circle cx=".5" cy=".5" r=".25" stroke="#452500" strokeWidth=".07" fill="none"/>}
        </g>;
      })}
      {area&&<g>
        <rect className="wic-outline" {...area} stroke="#000" strokeWidth=".18" fill="none"/>
        <rect className="wic-outline" {...area} stroke="#fff" strokeWidth=".09" strokeDasharray=".3 .14" fill="none"/>
      </g>}
      {probe&&containsPixel(probe,{width,height})&&<g>
        <rect {...probe} fill="none" width="1" height="1" stroke="#000" strokeWidth=".26"/>
        <rect {...probe} fill="none" width="1" height="1" stroke="#fff" strokeWidth=".13"/>
      </g>}
    </svg>
  </div>;
}
function ProbeSliders({p,limits,change,crop=false}:{p:Pixel;limits:Extent;change(value:Pixel):void;crop?:boolean}){
  return <div className="wic-sliders">{(['x','y'] as const).map(axis=>
    <label key={axis}>
      <span>{crop?'Origin ':''}{axis==='x'?'Column':'Row'}</span>
      <input type="range" min="0" max={(axis==='x'?limits.width:limits.height)-1} value={p[axis]}
        aria-label={(crop?'Crop ':'Pixel ')+(axis==='x'?'column':'row')} onChange={e=>change({...p,[axis]:e.currentTarget.valueAsNumber})}/>
      <b>{p[axis]}</b>
    </label>)}</div>;
}
function Frames({chosen}:Chosen){
  const [current,set]=useState<0|1|2>(frames[chosen]);
  return <>
    <Tile {...original} frame={current} title="Decoded frame"/>
    <ExploreOptions title="Frame index" labels={['0','1','2']} active={current} choose={n=>set(n===0?0:n===1?1:2)}/>
    <Readout label={'Frame '+current+' · sun '+position(sun[current])}>
      {['Morning','Noon','Evening'][current]+' is frame '+(current+1)+' of 3. The index begins at zero.'}
    </Readout>
  </>;
}
function Size({chosen}:Chosen){
  const shape=stages[chosen];
  const [p,change]=useState<Pixel>({x:0,y:0});
  const last={x:shape.width-1,y:shape.height-1};
  return <>
    <Tile {...shape} title="Measured source" probe={p} onChange={change} origin={pt=>toSource(pt,shape.factor,shape.origin)}/>
    <ProbeSliders p={p} limits={shape} change={change}/>
    <button type="button" className="wic-last" onClick={()=>change(last)}>Select last pixel</button>
    <Readout label={position(p)+' · '+swatch(toSource(p,shape.factor,shape.origin),1)}>
      {same(p,last)?'Last pixel. ':''}Coordinates start at zero. The bottom right is {position(last)}.
    </Readout>
  </>;
}
function Crop({chosen}:Chosen){
  const [p,change]=useState<Pixel>(crops[chosen]);
  const result=fromCrop(sun[1],p);
  const size={width:4,height:3};
  const limits={width:5,height:4};
  return <>
    <div className="wic-pair">
      <Tile {...original} title="Pick origin" area={{...p,...size}}
        onChange={pt=>change({x:Math.min(4,pt.x),y:Math.min(3,pt.y)})}/>
      <Tile {...size} title="Result" origin={pt=>({x:pt.x+p.x,y:pt.y+p.y})}/>
    </div>
    <ProbeSliders p={p} limits={limits} change={change} crop/>
    <Readout label={containsPixel(result,size)?'Sun at '+position(result):'Sun outside'}>
      {'The crop starts at '+position(p)+' and includes columns '+p.x+'–'+(p.x+3)+' and rows '+p.y+'–'+(p.y+2)+'.'}
    </Readout>
  </>;
}
function Scale({chosen}:Chosen){
  const n=zoomBy[chosen];
  const [point,set]=useState<Pixel>({x:sun[1].x*n,y:sun[1].y*n});
  const size=factorSize(original,n);
  const source=toSource(point,n);
  return <>
    <Tile {...size} onChange={set} title="Pick output" origin={p=>toSource(p,n)} probe={point}/>
    <ProbeSliders p={point} limits={size} change={set}/>
    <Readout label={'Source '+position(source)+' · '+swatch(source,1)}>
      {'Output '+position(point)+' takes one source sample. Divide each coordinate by '+n+' and round down.'}
    </Readout>
  </>;
}
function Turn({chosen}:Chosen){
  const [point,set]=useState<Pixel>(sun[1]);
  const [mode,select]=useState<number>(chosen);
  const angle=angles[mode]??90;
  const result=turnPixel(point,original,angle);
  return <>
    <div className="wic-pair">
      <Tile {...original} title="Pick input" onChange={set} probe={point}/>
      <Tile {...orientedSize(original,angle)} title="Output" origin={p=>undoTurn(p,original,angle)} probe={result}/>
    </div>
    <ProbeSliders p={point} limits={original} change={set}/>
    <ExploreOptions title="Orientation" labels={['90°','180°','Mirror']} active={mode} choose={select}/>
    <Readout label={position(point)+' → '+position(result)}>
      {angle==='mirror'?'Reverse columns. Keep the row.':angle===90?'The old column becomes the new row.':'Reverse both columns and rows.'}
    </Readout>
  </>;
}

export function ImagingFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'frames':return <Frames chosen={chosen}/>;
      case 'size':return <Size chosen={chosen}/>;
      case 'crop':return <Crop chosen={chosen}/>;
      case 'scale':return <Scale chosen={chosen}/>;
      case 'turn':return <Turn chosen={chosen}/>;
    }
  }
  return <Probe summary={bitmapviewResult(picture)??''}>{panel()}</Probe>;
}
