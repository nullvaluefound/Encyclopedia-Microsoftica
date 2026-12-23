import { useState, type CSSProperties } from 'react';
import {
  activity, audioStatus, bitmapPixel, mediaInterval, mixSize, packetSets, packetSize, strideValues,
  type Index, type Lookup,
} from '../../domain/media-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';
import '../styles/media-figures.css';

type Choice={chosen:Index};

function Mix({chosen}:Choice) {
  const [frames,select]=useState(120);
  const {bytes,total,count,ms}=mixSize(chosen,frames);
  return <>
    <b>One frame · {count} {count===1?'channel':'channels'}</b>
    <div className="mix-samples">
      {Array.from({length:count},(_,i)=><div key={'channel'+String(i)}>
        <span>{count===2?i===0?'Left':'Right':count===1?'Mono':'Ch '+(i+1)}</span>
        <div>{['B1','B2','B3','B4'].map(b=><b key={b}>{b}</b>)}</div>
        <span>4 B</span>
      </div>)}
    </div>
    <label>Compare packet lengths · {frames} frames
      <input type="range" aria-label="Frames to compare" min={24} max={480} value={frames}
        step={24} onChange={e=>select(e.target.valueAsNumber)}/>
    </label>
    <div className="mix-scale"><i style={{width:frames/480*100+'%'}}/></div>
    <div className="chip-readout" role="status">
      <b>{frames} × {bytes} B = {total} B</b> · {ms} ms
    </div>
    <small>Each channel contributes four bytes. Compare another length at 48,000 frames per second. The lab uses 120 frames.</small>
  </>;
}

function Packets({chosen}:Choice){
  const [at,set]=useState(0);
  const [held,hold]=useState(false);
  const [message,say]=useState('Query only · no packet acquired.');
  const queue=packetSets[chosen].slice(at);
  const {next,total}=packetSize(queue);
  function release(read:boolean){
    hold(false);
    set(at+Number(read));
    say(read?'Consumed '+next+' frames.':'Read none · same packet offered again.');
  }
  return <>
    <div className="bar"><b>Queue · {total} frames</b><small>{held?'Packet acquired':'Next at left'}</small></div>
    <div className="packet-row">
      {queue.map((length,i)=><div key={length} data-held={held&&i===0} style={{width:length/168*100+'%'}}>
        <small>{i===0?held?'Held':'Next':'Later'}</small>{length}
      </div>)}
      {!next&&<small>No packet waiting</small>}
    </div>
    <div className="figure-choices">
      {held?<><button type="button" onClick={()=>release(true)}>Read all</button>
        <button type="button" onClick={()=>release(false)}>Read none</button></>:
        <button type="button" disabled={!next} onClick={()=>{hold(true);say('Release after reading the whole packet or none.');}}>
          Acquire packet
        </button>}
      <button type="button" aria-label="Restore queue" title="Restore queue"
        onClick={()=>{set(0);hold(false);say('Queue restored.');}}><Icon name="reset" size={16}/></button>
    </div>
    <div className="chip-readout" role="status">
      <b>{held?'Held':'Next'} · {next} frames</b><br/>{message}
    </div>
    <small>Follow the size query with a sample acquisition. Both read choices release the packet. Only Read all advances the queue.</small>
  </>;
}

function Sessions({chosen}:Choice){
  const initial=activity[chosen]??[];
  const [streams,update]=useState<readonly Lookup[]>(initial);
  const {state,output}=audioStatus(streams);
  return <>
    <div className="bar"><b>Rendering streams</b>
      <button type="button" className="text-link" onClick={()=>update(initial)}><Icon name="reset" size={15}/>Restore</button>
    </div>
    <div className="streams">
      {streams.map((s,i)=>{
        const name=i===0?'Preview':'Timeline';
        const live=s==='Running';
        const removed=s==='Released';
        return <div key={name} data-state={s}>
          <span><b>{name}</b><small>{s}</small></span>
          <button type="button" disabled={removed} aria-label={(live?'Stop ':'Start ')+name}
            onClick={()=>update(streams.map((v,k)=>k===i?live?'Stopped':'Running':v))}>
            <Icon name={live?'pause':'play'} size={14}/>{live?'Stop':'Start'}
          </button>
          <button type="button" disabled={removed} aria-label={'Release '+name}
            onClick={()=>update(streams.map((v,k)=>k===i?'Released':v))}>Release</button>
        </div>;
      })}
    </div>
    <div className="chip-readout" role="status">{output}</div>
    <small>{state==='Expired'?'To compare other states, restore a snapshot that still has streams.':
      'Stop leaves the stream present. Release removes its final reference. Restore reloads the original snapshot.'}</small>
  </>;
}

const palette=[
  [15,53,93],[29,118,159],[70,204,203],
  [56,65,155],[130,82,202],[249,118,155],
  [109,43,79],[235,116,55],[255,211,99],
] as const;

function Bitmap({chosen}:Choice){
  const stride=strideValues[chosen];
  const [offset,choose]=useState(2*stride);
  const selected=bitmapPixel(stride,offset);
  const index=selected?.kind==='color'?selected.index:-1;
  const channel=selected?.kind==='color'?selected.channel:0;
  const name=['Red','Green','Blue'][channel];
  return <>
    <div className="image-sample">
      <div className="image-tiles">
        {palette.map(([r,g,b],i)=>{
          const start=Math.floor(i/3)*stride+i%3*3;
          return <button type="button" key={start} aria-label={'Pixel '+(i+1)+' at byte '+start}
            aria-pressed={i===index} onClick={()=>choose(start)} style={{'--color':'rgb('+r+' '+g+' '+b+')'} as CSSProperties}>
            <span>{i+1}</span>
          </button>;
        })}
      </div>
      <div>
        <b>3 × 3 pixels</b>
        <small>RGB · 3 bytes each</small>
        <small>Stride · {stride} B</small>
        <small>Gap · {stride-9} B</small>
        <small>Buffer · 48 B</small>
      </div>
    </div>
    <div className="image-bytes" aria-hidden="true">
      {Array.from({length:48},(_,n)=>{
        const cell=bitmapPixel(stride,n);
        const i=cell?.kind==='color'?cell.index:-1;
        return <span key={'byte'+String(n)} data-current={offset===n} data-kind={cell?.kind}
          data-pixel={i>=0&&i===index} data-channel={cell?.kind==='color'?cell.channel:undefined}>
          {cell?.kind==='color'?'RGB'[cell.channel]:cell?.kind==='gap'?'·':'–'}
        </span>;
      })}
    </div>
    <label>Inspect byte · {offset}
      <input type="range" aria-label="Inspect output byte" min={0} max={47} value={offset}
        onChange={e=>choose(e.target.valueAsNumber)}/>
    </label>
    <div className="chip-readout" role="status">
      <b>Byte {offset} · </b>
      {selected?.kind==='color'?<>Pixel {selected.index+1} · {name} {palette[selected.index]?.[channel]}
        <br/>Row {selected.row+1} · Column {selected.column+1} · RGB {selected.first}–{selected.first+2}</>:
        selected?.kind==='gap'?'Gap after row '+(selected.row+1):'Unused buffer space'}
    </div>
    <small>The grid lists bytes in order, 12 per line. Dots separate image rows. Dashes mark spare space. Select a pixel or move one byte at a time.</small>
  </>;
}

function Clip({chosen}:Choice) {
  const [ms,move]=useState(()=>mediaInterval(chosen,0).start??0);
  const {start,end,phase}=mediaInterval(chosen,ms);
  return <>
    <div className="bar"><b>Clip timeline</b><small>Duration · 40 ms</small></div>
    <div className="clip-ruler">
      {start!==null?<span style={{left:start/120*100+'%'}}>40 ms</span>:<small>Timestamp unavailable</small>}
      <i style={{left:ms/120*100+'%'}}/>
    </div>
    <div className="clip-labels">{[0,40,80,120].map(t=><span key={t}>{t}</span>)}</div>
    <label>Inspect time · {ms} ms
      <input type="range" aria-label="Inspect clip time" aria-valuetext={ms+' milliseconds'} min={0} max={120}
        value={ms} onChange={e=>move(e.target.valueAsNumber)}/>
    </label>
    {start!==null&&end!==null&&<div className="figure-choices">
      <button type="button" onClick={()=>move(start)}>Start · {start}</button>
      <button type="button" onClick={()=>move(end-1)}>Last ms · {end-1}</button>
      <button type="button" onClick={()=>move(end)}>End · {end}</button>
    </div>}
    <div className="chip-readout" role="status">{ms} ms · {start===null?'Unknown position':phase+' the sample'}</div>
    <small>{start===null?'The sample has a length, but no timestamp to locate it on the clip.':
      'This model includes the starting instant and excludes the ending instant. The sample time uses a position in the clip.'}</small>
  </>;
}

const figures={mix:Mix,packets:Packets,sessions:Sessions,bitmap:Bitmap,clip:Clip};
export function MediaFigure({picture:{scene,chosen}}:{picture:Drawing<'media'>}){
  const Figure=figures[scene];
  return <div className="media-figure" key={scene+chosen}><Figure chosen={chosen}/></div>;
}
