import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { remoteviewResult, initialWidth, localWidths, pixelBits, sizes, rawBytes, stateName, difference } from '../../domain/remoteview-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/remoteview-figures.css';

type Picture=Drawing<'remoteview'>;
type Chosen={chosen:0|1|2};
function Screen({w,h,otherW,otherH,label,dim=false}:{
  w:number;h:number;otherW:number;otherH:number;label:string;dim?:boolean;
}){
  const scale=Math.min(260/Math.max(w,otherW),142/Math.max(h,otherH));
  const x=(284-Math.max(w,otherW)*scale)/2;
  return <svg viewBox="0 0 284 175" className="rd-view" role="img"
    aria-label={w+' by '+h+' desktop. '+label+' '+otherW+' by '+otherH+'.'}>
    <g transform={'translate('+x+' 10)'}>
      <rect x="0" y="0" width={w*scale} height={h*scale} fill="var(--selected)" stroke="var(--link)" rx="4"/>
      <g transform={'scale('+(w*scale/260)+' '+(h*scale/142)+')'}>
        <path d="M1 126H259V141H1Z" fill="var(--bench)"/>
        <path d="M102 134h7m5 0h7m5 0h7m5 0h7m5 0h7" stroke="var(--link)" strokeWidth="6"/>
        <rect x="16" y="16" width="134" height="89" rx="4" fill="var(--bench)" stroke="var(--link)"/>
        <path d="M17 31H149M48 31V104" stroke="var(--border)"/>
        <path d="M24 23h39m-40 17h18m-18 8h13m-13 8h20m-20 10h15" stroke="var(--muted)" strokeWidth="2"/>
        <path d="M58 43h42m-42 8h66m-66 8h29" stroke="var(--native)" strokeWidth="3"/>
        <rect x="110" y="57" width="123" height="59" rx="3" fill="var(--panel)" stroke="var(--native)"/>
        <path d="M113 70h115" stroke="var(--control)"/>
        <path d="M119 99l22 -12 18 14 25 -21 18 14 19-5" fill="none" stroke="var(--complete)" strokeWidth="2"/>
        <path d="M222 105l-16 -6 6 16 2-7Z" fill="var(--ink)"/>
        <circle cx="249" cy="134" r="4" fill="var(--warning)"/>
      </g>
      {dim&&<path d={'M0 0H'+w*scale+'V'+h*scale+'H0Z M0 0H'+otherW*scale+'V'+otherH*scale+'H0Z'}
        fillRule="evenodd" fill="var(--canvas)" opacity=".8"/>}
      <rect width={otherW*scale} height={otherH*scale} stroke="var(--warning)" strokeWidth="2"
        fill="none" strokeDasharray="6 3" rx="3"/>
    </g>
    <text x="142" y="169" textAnchor="middle" fontSize="12" fill="var(--warning)">
      {label+' · '+otherW+' × '+otherH}
    </text>
  </svg>;
}
function Dimensions({chosen}:Chosen){
  const [index,set]=useState(0);
  const local=([960,1280,1440] as const)[index]??960;
  const width=initialWidth[chosen]||local;
  return <>
    <Screen w={width} h={900} otherW={local} otherH={local*9/16} label="Viewer"/>
    <ExploreOptions title="Control width in pixels" labels={['960','1280','1440']} active={index} choose={set}/>
    <Readout label={'Request '+width+' × 900'}>
      {initialWidth[chosen]?'The explicit width stays the same as you adjust the control.':'Zero uses the control width at setup. The height setting remains explicit.'}
    </Readout>
  </>;
}
function Depth({chosen}:Chosen){
  const [index,set]=useState(0);
  const w=([1600,1280,1920] as const)[index]??1600;
  const h=w*9/16;
  return <>
    <div className="rd-depth">
      {pixelBits.map(n=><div key={n} data-chosen={n===pixelBits[chosen]}>
        <b>{(n===pixelBits[chosen]?'→ ':'')+n+' bit'}</b>
        <span>{rawBytes(w,h,n)} B</span>
        <div><i style={{width:n/32*100+'%'}}/></div>
      </div>)}
    </div>
    <ExploreOptions title="Desktop width at 16∶9" labels={['1600','1280','1920']} active={index} choose={set}/>
    <Readout label={rawBytes(w,h,pixelBits[chosen])+' raw bytes'}>
      {w+' × '+h+' pixels × '+pixelBits[chosen]/8+' bytes per pixel. Transport and padding are outside this estimate.'}
    </Readout>
  </>;
}
function Status({chosen}:Chosen){
  const [index,set]=useState<number>(chosen===0?1:chosen===1?0:2);
  const code=([0,2,1] as const)[index]??0;
  return <>
    <div className="rd-tests">
      <div><span>State code</span><b>{code}</b></div>
      <div><code>state != 0</code><b>{code?'True':'False'}</b></div>
      <div><code>state == 1</code><b>{code===1?'True':'False'}</b></div>
    </div>
    <ExploreOptions title="Snapshot" labels={['Before','During','After']} active={index} choose={set}/>
    <Readout label={stateName[code]}>
      {code===2?'A nonzero test would report success too early. A value of two means the control is still connecting.':
        'Both tests agree in this snapshot. Compare with the moment during setup.'}
    </Readout>
  </>;
}
function Fit({chosen}:Chosen){
  const [fixed,set]=useState(chosen===1?1:0);
  const w=localWidths[chosen],h=w*9/16;
  return <>
    <Screen w={fixed?1600:w} h={fixed?900:h} otherW={w} otherH={h} dim={!!fixed} label="Viewport"/>
    <ExploreOptions title="Presentation" labels={['Fit','Original scale']} active={fixed} choose={set}/>
    <Readout label={fixed?'100% · partial view':w/16+'% · full image'}>
      {fixed?'Content beyond the dashed rectangle is out of view. The bottom-right dot falls outside.':
        'The full 1600 × 900 desktop fits at this scale. The dot is visible in the bottom right.'}
    </Readout>
  </>;
}
function Resize({chosen}:Chosen){
  const [index,set]=useState<number>(chosen);
  const [w,h]=sizes[index]??sizes[0];
  return <>
    <Screen w={w} h={h} otherW={1600} otherH={900} label="Previous"/>
    <ExploreOptions title="Received event" labels={['Wider','Narrower','Taller']} active={index} choose={set}/>
    <Readout label={'Width '+difference(w-1600)+' · height '+difference(h-900)}>
      {'The new desktop is '+w+' × '+h+'. The dashed outline marks the previous bounds.'}
    </Readout>
  </>;
}

export function RemoteDesktopFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'dimensions':return <Dimensions chosen={chosen}/>;
      case 'depth':return <Depth chosen={chosen}/>;
      case 'status':return <Status chosen={chosen}/>;
      case 'fit':return <Fit chosen={chosen}/>;
      case 'resize':return <Resize chosen={chosen}/>;
    }
  }
  return <Probe summary={remoteviewResult(picture)??''}>{panel()}</Probe>;
}
