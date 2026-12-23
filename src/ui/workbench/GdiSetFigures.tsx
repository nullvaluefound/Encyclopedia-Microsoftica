import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { gdisetResult, type Box, type Position, belongs, coverage, grid, inShape, modes, moved, moves, pointResult, probes, shapeA, shapeB, widths } from '../../domain/gdiset-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/gdiset-figures.css';

type Picture=Drawing<'gdiset'>;
type Chosen={chosen:0|1|2};
function Surface({mode=0,rect,point,bounds,pick}:{mode?:number;rect?:Box;point?:Position;bounds?:Box;pick?:(p:Position)=>void}){
  function move(event:React.PointerEvent<SVGSVGElement>){
    const mat=event.currentTarget.getScreenCTM();
    if(!mat||!pick)return;
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(mat.inverse());
    pick({x:Math.max(1,Math.min(11,Math.floor(p.x/2)*2+1)),y:Math.max(1,Math.min(7,Math.floor(p.y/2)*2+1))});
  }
  return <div className="rg-surface">
    <svg viewBox="-1.25 -1.25 14 10" aria-hidden="true" data-pick={!!pick}
      onPointerDown={e=>{
        if(pick&&e.button===0){e.currentTarget.setPointerCapture(e.pointerId);move(e)}
      }}
      onPointerMove={e=>{if(e.currentTarget.hasPointerCapture(e.pointerId))move(e)}}>
      {[0,2,4,6,8,10,12].map(x=><text x={x} y={-.46} key={x}>{x}</text>)}
      {[0,2,4,6,8].map(y=><text x={-.65} y={y+.2} key={y}>{y}</text>)}
      {grid.map(({x,y})=>{
        const selected=rect?inShape(rect,x,y):belongs(mode,x,y);
        const excluded=!!bounds&&inShape(bounds,x,y)&&!selected;
        return <g key={x+','+y}>
          <rect x={x-.95} y={y-.95} width="1.9" height="1.9" rx=".12" className="rg-cell" data-on={selected}/>
          {selected&&<path d={'M '+(x-.38)+' '+(y+.38)+' l .76 -.76'} className="rg-hatch"/>}
          {excluded&&<path d={'M '+(x-.32)+' '+(y-.32)+' l .64 .64 m 0 -.64 l -.64 .64'} className="rg-outside"/>}
        </g>;
      })}
      <rect {...(rect??shapeA)} className="rg-a"/>
      {!rect&&<rect {...shapeB} className="rg-b"/>}
      {bounds&&<rect x={bounds.x-.19} y={bounds.y-.19} width={bounds.width+.38} height={bounds.height+.38} className="rg-border"/>}
      {point&&<g transform={'translate('+point.x+' '+point.y+')'}>
        <circle r=".54" className="rg-marker"/><circle r=".23" className="rg-fill"/>
      </g>}
    </svg>
    {!rect&&<div><b>A · solid</b><b>B · dashed</b>{bounds&&<span>× · outside</span>}</div>}
  </div>;
}
function PositionControls({labels,point,range,change}:{labels:readonly [string,string];point:Position;range:[number,number,number,number];change:(p:Position)=>void}){
  const [xmin,xmax,ymin,ymax]=range;
  return <div className="rg-controls">
    <label>{labels[0]} · {point.x}
      <input type="range" min={xmin} max={xmax} step="2" value={point.x} onChange={e=>change({...point,x:+e.currentTarget.value})}/>
    </label>
    <label>{labels[1]} · {point.y}
      <input type="range" min={ymin} max={ymax} step="2" value={point.y} onChange={e=>change({...point,y:+e.currentTarget.value})}/>
    </label>
  </div>;
}
function Rectangle({chosen}:Chosen){
  const [size,set]=useState<Position>({x:widths[chosen],y:6});
  const area=size.x*size.y;
  return <>
    <Surface rect={{x:0,y:0,width:size.x,height:size.y}} pick={({x,y})=>set({x:x+1,y:y+1})}/>
    <PositionControls point={size} change={set} range={[2,12,2,8]} labels={['Right edge','Bottom edge']}/>
    <Readout label={size.x+' × '+size.y+' · '+area+' square units'}>
      {area/4+' squares of four square units each. Drag on the surface to set the last included square.'}
    </Readout>
  </>;
}
function Combined({chosen,box}:{chosen:number;box:boolean}){
  const [mode,set]=useState(chosen);
  const {area,bounds,empty}=coverage(mode);
  return <>
    <Surface mode={mode} {...(box?{bounds}:{})}/>
    <ExploreOptions title="Keep squares using" labels={modes} active={mode} choose={set}/>
    <Readout label={box?bounds.width+' × '+bounds.height+' · '+empty+' units² outside':area+' square units · '+(mode===1?'simple':'complex')}>
      {box?'The bounds begin at ('+bounds.x+', '+bounds.y+'). '+empty/4+' squares inside the box fall outside the shape.':
        area/4+' squares remain. '+['Keep either or both inputs.','Keep only the shared part.','Remove the overlap from both inputs.'][mode]}
    </Readout>
  </>;
}
function Combine({chosen}:Chosen){return <Combined chosen={chosen} box={false}/>}
function Bounds({chosen}:Chosen){return <Combined chosen={chosen} box/>}
function Point({chosen}:Chosen){
  const [point,set]=useState<Position>({x:probes[chosen],y:3});
  const [mode,change]=useState(2);
  return <>
    <Surface mode={mode} point={point} pick={set}/>
    <ExploreOptions title="Test a point in" labels={modes} active={mode} choose={change}/>
    <PositionControls point={point} change={set} range={[1,11,1,7]} labels={['Probe x','Probe y']}/>
    <Readout label={pointResult(mode,point.x,point.y)}>
      {belongs(mode,point.x,point.y)?'Hit. ':'Miss. '}Drag the marker or use the sliders to test any square center.
    </Readout>
  </>;
}
function Offset({chosen}:Chosen){
  const [dx,dy]=moves[chosen];
  const [p,set]=useState<Position>({x:4+dx,y:2+dy});
  return <>
    <Surface rect={{...p,width:4,height:4}} point={{x:p.x+1,y:p.y+1}}
      pick={({x,y})=>set({x:Math.min(8,x-1),y:Math.min(4,y-1)})}/>
    <PositionControls point={p} change={set} range={[0,8,0,4]} labels={['Left edge','Top edge']}/>
    <Readout label={moved(p.x,p.y)}>
      {'Displacement ('+(p.x-4)+', '+(p.y-2)+') from the original position. The area stays at 16 square units. Drag to move the marker and region together.'}
    </Readout>
  </>;
}

export function GdiSetFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'rectangle':return <Rectangle chosen={chosen}/>;
      case 'combine':return <Combine chosen={chosen}/>;
      case 'point':return <Point chosen={chosen}/>;
      case 'box':return <Bounds chosen={chosen}/>;
      case 'offset':return <Offset chosen={chosen}/>;
    }
  }
  return <Probe summary={gdisetResult(picture)??''}>{panel()}</Probe>;
}
