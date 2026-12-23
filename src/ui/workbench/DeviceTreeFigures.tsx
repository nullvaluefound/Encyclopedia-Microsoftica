import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { pnpviewResult, deviceNames, deviceStart, deviceTree, relativeOf, idSizes, propertySizes, bufferResult } from '../../domain/pnpview-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/pnpview-figures.css';

type Picture=Drawing<'pnpview'>;
type Chosen={chosen:0|1|2};
type WalkDirection=keyof typeof deviceStart;
const commands=['Parent','First child','Next sibling'] as const;
const directions=['up','first','next'] as const;
function Tree({chosen,mode}:Chosen&{mode:WalkDirection}){
  const origin=deviceStart[mode][chosen];
  const [from,setFrom]=useState<number>(origin);
  const [direction,turn]=useState<WalkDirection>(mode);
  const target=relativeOf(from,direction);
  function node(id:number){
    const isStart=id===from,end=id===target;
    return <button type="button" key={id} aria-pressed={isStart}
      aria-label={deviceNames[id]+', handle '+id+(end?', destination':'')}
      data-end={end} onClick={()=>setFrom(id)}>
      <b>{id}</b><span>{deviceNames[id]}</span>{end&&<span aria-hidden="true">✓</span>}
    </button>;
  }
  return <>
    <p>Pick a start node. A check marks the destination.</p>
    <div className="device-families">
      {deviceTree.map(({parent,children})=>
        <div className="device-family" key={parent}>
          {node(parent)}
          <div className="device-children">{children.map(node)}</div>
        </div>)}
    </div>
    <ExploreOptions title="Follow one relation" labels={commands}
      active={directions.indexOf(direction)} choose={index=>turn(directions[index]??mode)}/>
    <Readout label={deviceNames[from]+' → '+(target?deviceNames[target]:'No match in view')}>
      {target?'Handle '+target+'. '+(direction==='next'?'Both share a parent.':direction==='up'?'One step toward the root.':'One step down to the first child.'):
      'This drawing omits the rest of the tree. Choose another direction or a new starting node.'}
    </Readout>
    <div className="device-advance">
      <button type="button" disabled={!target} onClick={()=>target&&setFrom(target)}>Move here</button>
      <button type="button" onClick={()=>{setFrom(origin);turn(mode);}}>Start over</button>
    </div>
  </>;
}
function Up({chosen}:Chosen){return <Tree chosen={chosen} mode="up"/>;}
function First({chosen}:Chosen){return <Tree chosen={chosen} mode="first"/>;}
function Next({chosen}:Chosen){return <Tree chosen={chosen} mode="next"/>;}

const values=['ROOT\\CAM\\2','Studio'] as const;
function DeviceBuffer({chosen,property}:Chosen&{property:boolean}){
  const labels=property?propertySizes:idSizes;
  const [active,set]=useState<number>(chosen);
  const value=property?values[1]:values[0];
  const size=labels[active]??labels[0];
  const bytes=property?2:1;
  const slots=size/bytes;
  const length=value.length+1;
  return <>
    <div className="device-buffer">
      {Array.from({length:Math.max(length,slots)},(_,n)=>
        <div key={'unit'+String(n)} data-fit={n<slots} data-null={n===length-1}>
          <b>{n===length-1?'NUL':value[n]??'—'}</b><span>{bytes*n}{property?'–'+(2*n+1):''}</span>
        </div>)}
    </div>
    <p>{property?'Byte offsets':'WCHAR indices'} start at zero. Dashed cells fall outside the buffer.</p>
    <ExploreOptions title="Available capacity" active={active} labels={labels.map(n=>n+(property?' bytes':' units'))} choose={set}/>
    <Readout label={bufferResult(property,size,value.length)}>
      {length+' positions including the terminator. '+(slots>=length?'The entire string fits.':
        property?'Retry with space for the complete property.':'Check the short-buffer result before reading the contents.')}
    </Readout>
  </>;
}
function Id({chosen}:Chosen){return <DeviceBuffer chosen={chosen} property={false}/>;}
function Property({chosen}:Chosen){return <DeviceBuffer chosen={chosen} property/>;}

export function DeviceTreeFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'up':return <Up chosen={chosen}/>;
      case 'first':return <First chosen={chosen}/>;
      case 'next':return <Next chosen={chosen}/>;
      case 'id':return <Id chosen={chosen}/>;
      case 'property':return <Property chosen={chosen}/>;
    }
  }
  return <Probe summary={pnpviewResult(picture)??''}>{panel()}</Probe>;
}
