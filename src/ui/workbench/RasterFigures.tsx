import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { rasterResult, mipChain, textures, samples, ports, position, scissors, passes, cells, mesh } from '../../domain/raster-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/raster-figures.css';

type Picture=Drawing<'raster'>;
type Chosen={chosen:0|1|2};
function Texture({chosen}:Chosen){
  const chain=mipChain(textures[chosen]);
  const [at,select]=useState(0);
  const level=chain[chain.length===1?0:at];
  if(!level)return null;
  return <>
    <div className="dx-mips" aria-hidden="true">
      {chain.map(item=><div key={item.texels} data-current={item===level}>
        <svg aria-hidden="true" viewBox="0 0 84 84">
          <rect x="1" y="1" width="82" height="82" rx="4" className="dx-frame"/>
          {Array.from({length:item.texels},(_,i)=>({x:i%item.w,y:Math.floor(i/item.w)})).map(({x,y})=>
            <rect key={x+'-'+y} x={3+(8-item.w)*5+x*10} y={3+(8-item.h)*5+y*10} width="8" height="8" rx="1"
              className="dx-texel" data-probe={chain.length===1&&((at===1&&y===0)||(at===2&&x===0))} data-accent={(x+y)%2===1}/>)}
        </svg>
        <small>{item.w} × {item.h}</small>
      </div>)}
    </div>
    {chain.length>1?<ExploreOptions title="Inspect mip level" labels={chain.map((_,i)=>String(i))} active={at} choose={select}/>:
      <ExploreOptions title="Inspect the base image" labels={['Entire level','One row','One column']} active={at} choose={select}/>}
    <Readout label={level.w+' × '+level.h+' · '+level.texels+' texels'}>
      {chain.length===1?['This resource has no lower-resolution levels.','Eight texels run across each row.','Each column is four texels tall.'][at]:
        'Level '+at+' accounts for '+level.texels+' of '+chain.reduce((sum,item)=>sum+item.texels,0)+' texels in this slice.'}
    </Readout>
  </>;
}

function Quality({chosen}:Chosen){
  const [index,select]=useState(0);
  const {count,levels}=samples[chosen];
  return <>
    <div className="dx-qualities" aria-hidden="true">
      {samples.map(row=><div key={row.count} data-current={row.count===count}>
        <b>{row.count}×</b>
        {[0,1,2,3].map(i=><span key={i} data-set={i<row.levels} data-index={i===index}>{i<row.levels?i:'—'}</span>)}
      </div>)}
    </div>
    <ExploreOptions title="Try an ordinary quality index" labels={['0','1','2','3']} active={index} choose={select}/>
    <Readout label={count+' samples · index '+index}>
      {index<levels?'Available. The ordinary index is below '+levels+'.':'Outside the '+levels+' available '+(levels===1?'level.':'levels.')}
    </Readout>
  </>;
}

function coordinate(event:React.PointerEvent<SVGSVGElement>){
  if(event.type==='pointerdown'){
    if(event.button!==0)return;
    event.currentTarget.setPointerCapture(event.pointerId);
  }
  if(!event.currentTarget.hasPointerCapture(event.pointerId))return;
  const transform=event.currentTarget.getScreenCTM();
  if(transform)return new DOMPoint(event.clientX,event.clientY).matrixTransform(transform.inverse());
}
function axis(value:number){
  return Math.round(20*Math.max(-1,Math.min(1,value)))/20;
}
function Viewport({chosen}:Chosen){
  const port=ports[chosen];
  const [point,move]=useState({x:0.5,y:0.5});
  const {x,y}=position(port,point.x,point.y);
  const format=(v:number)=>Number(v.toFixed(2));
  function place(e:React.PointerEvent<SVGSVGElement>){
    const pos=coordinate(e);
    if(pos)move({x:axis(2*(pos.x-port.x)/port.w-1),y:axis(1-2*(pos.y-port.y)/port.h)});
  }
  return <>
    <svg aria-hidden="true" className="dx-image dx-move" viewBox="-9 -9 338 198"
      onPointerDown={place} onPointerMove={place}>
      <rect width="320" height="180" className="dx-frame"/>
      <rect x={port.x} y={port.y} width={port.w} height={port.h} className="dx-inset"/>
      {[1,2,3].map(i=><path key={i} className="dx-grid" d={'M'+(port.x+port.w*i/4)+' '+port.y+'v'+port.h+
        ' M'+port.x+' '+(port.y+port.h*i/4)+'h'+port.w}/>)}
      <path className="dx-cross" d={'M0 '+y+'H320M'+x+' 0V180'}/>
      <circle className="dx-point" cx={x} cy={y} r="6"/>
    </svg>
    <div className="dx-axes">
      {(['x','y'] as const).map(field=><label key={field}>Normalized {field} · <b>{point[field]}</b>
        <input type="range" min="-1" max="1" step="0.05" aria-label={'Normalized '+field}
          value={point[field]} onChange={e=>move({...point,[field]:+e.target.value})}/>
      </label>)}
    </div>
    <ExploreOptions title="Drag the point or set its position" labels={['Center','Top left','Reference']}
      active={point.x===0&&point.y===0?0:point.x===-1&&point.y===1?1:point.x===0.5&&point.y===0.5?2:-1}
      choose={i=>move(i===0?{x:0,y:0}:i===1?{x:-1,y:1}:{x:0.5,y:0.5})}/>
    <Readout label={'Mapped point · x '+format(x)+' · y '+format(y)}>
      x = {port.x} + {port.w/2} × (1 + {point.x})<br/>
      y = {port.y} + {port.h/2} × (1 − {point.y})
    </Readout>
  </>;
}
function Clip({chosen}:Chosen){
  const box=scissors[chosen];
  const [point,inspect]=useState({x:5,y:2});
  const {x,y}=point;
  function place(event:React.PointerEvent<SVGSVGElement>){
    const p=coordinate(event);
    if(p)inspect({x:Math.max(0,Math.min(7,Math.floor(p.x/30))),y:Math.max(0,Math.min(5,Math.floor(p.y/30)))});
  }
  return <>
    <svg aria-hidden="true" className="dx-image dx-move" viewBox="-4 -4 248 188"
      onPointerDown={place} onPointerMove={place}>
      {cells.map(cell=><rect key={cell.x+'-'+cell.y} className="dx-pixel" x={cell.x*30+2} y={cell.y*30+2}
        width="26" height="26" rx="3" data-passes={passes(box,cell.x,cell.y)}/>)}
      <path className="dx-box" d={'M'+box.left*30+' '+box.top*30+'H'+box.right*30+'V'+box.bottom*30+'H'+box.left*30+'Z'}/>
      <circle cx={x*30+15} cy={y*30+15} className="dx-point" r="8"/>
    </svg>
    <div className="dx-axes">
      <label>Column · {x}<input type="range" aria-label="Pixel column" min="0" max="7" value={x} onChange={e=>inspect({x:+e.target.value,y})}/></label>
      <label>Row · {y}<input type="range" aria-label="Pixel row" min="0" max="5" value={y} onChange={e=>inspect({x,y:+e.target.value})}/></label>
    </div>
    <Readout label={'Center ('+(x+0.5)+', '+(y+0.5)+') · '+(passes(box,x,y)?'Passes':'Clipped')}>
      Left {box.left} · top {box.top} · right {box.right} · bottom {box.bottom}
    </Readout>
  </>;
}

function Triangles({chosen}:Chosen){
  const [index,visit]=useState<number>(chosen*3);
  const triangle=Math.floor(index/3);
  const entry=mesh[triangle];
  const point=entry?.points[index%3];
  if(!entry||!point)return null;
  const inRange=(i:number)=>i>=chosen&&i<=chosen+1;
  return <>
    <svg className="dx-image dx-triangles" viewBox="-12 -12 344 184" aria-hidden="true">
      {mesh.map(({name,points},i)=>{
        const left=(i%2===0?47:112)+Math.floor(i/2)*160;
        const top=i%2===0?48:113;
        return <g key={name} data-active={i===triangle} data-inside={inRange(i)}>
          <polygon points={points.map(([x,y])=>(x*160)+','+(y*160)).join(' ')}/>
          <text x={left} y={top} dominantBaseline="middle" textAnchor="middle">{name}</text>
        </g>;
      })}
      <circle key={index} className="dx-point" r="7" cx={point[0]*160} cy={point[1]*160}/>
    </svg>
    <label>Vertex {index} · range 0–11
      <input aria-label="Vertex index" type="range" min="0" max="11" value={index} onChange={e=>visit(+e.target.value)}/>
    </label>
    <ExploreOptions title="Start of each triangle" labels={mesh.map(t=>t.name)} active={triangle} choose={i=>visit(3*i)}/>
    <Readout label={'Triangle '+entry.name+' · vertex '+index}>
      {inRange(triangle)?'Included in this draw.':'Outside this draw.'} This is vertex {index%3+1} of its triple.
    </Readout>
  </>;
}

export function RasterFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'levels':return <Texture chosen={chosen}/>;
      case 'samples':return <Quality chosen={chosen}/>;
      case 'port':return <Viewport chosen={chosen}/>;
      case 'clip':return <Clip chosen={chosen}/>;
      case 'draw':return <Triangles chosen={chosen}/>;
    }
  }
  return <Probe summary={rasterResult(picture)??''}>{panel()}</Probe>;
}
