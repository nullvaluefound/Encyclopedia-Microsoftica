import { useId } from 'react';
import type { Component } from '../../domain/atlas.ts';
import { Icon, type Glyph } from './Icon';
import { layerLabels, symbols } from './labels';
import { BreakableName } from './BreakableName';

// The same projected base holds each participant, so a change of layer or
// component type remains legible even when the learner disables movement.
export function Machine({glyph,type}:{glyph:Glyph;type:Component['componentType']}) {
  const id=useId();
  const stack=['kernel-service','hardware','device-stack','firmware','driver','subsystem','architecture'].includes(type);
  const tile=type==='boundary';
  return <svg className="machine" aria-hidden="true" viewBox="0 0 168 132" fill="none" stroke="currentColor" strokeLinejoin="round">
    <defs>
      <linearGradient id={id} x1="0" y1="0" x2=".8" y2="1">
        <stop stopColor="currentColor" stopOpacity=".32"/>
        <stop offset=".98" stopColor="currentColor" stopOpacity=".035"/>
      </linearGradient>
    </defs>
    <g strokeWidth="1.2">
      <path d="M84 51 159 87 84 124 9 87Z" fill={`url(#${id})`} strokeOpacity=".26"/>
      <path d="M9 87v6l75 36v-5m0 5 75-36v-6" opacity=".32"/>
      <path d="M84 65 132 87 84 110 36 87Z" strokeDasharray="2 3" opacity=".5"/>
      <path d="m30 88-8-4m110-6 10 5M50 88H19m99 0h32M64 102l-8 4-12-6h-9m68 2 8 4 12-6h10" opacity=".6"/>
      <g stroke="none" fill="currentColor">
        <circle cx="18" cy="88" r="2"/><circle cx="150" cy="88" r="2"/>
        <circle cx="35" cy="100" r="2"/><circle cx="133" cy="100" r="2"/>
        <circle cx="84" cy="117" r="2.4"/>
      </g>
    </g>
    <g className="machine-unit">
      {stack ?
        [77,64,51].map(y=><g key={y} transform={`translate(84 ${y})`}>
          <path d="M-46 0v8l46 22L46 8V0" fill="var(--bench)"/>
          <path d="M-46 0l46 22L46 0 0-22Z" fill="var(--bench)"/>
          <path d="M-46 0l46 22L46 0 0-22Z" fill={`url(#${id})`}/>
          <path d="M0 22v8m33-20 2-1m4-2 2-1" strokeWidth="1.75"/>
        </g>) : <>
        <path d="M57 78 84 65 111 78v8L84 99 57 86Z" fill="var(--bench)"/>
        <path d="M57 78 84 91 111 78M84 91v8" opacity=".8"/>
        <path d="M46 40v41l38 18 38-18V40" strokeDasharray={tile?'4 3':'2 4'} opacity=".65"/>
        {tile && <path d="M42 17 30 23v51l12 6M126 17l12 6v51l-12 6" strokeWidth="2"/>}
      </>}
      <g transform={stack?'translate(0 -10)':'translate(0 4)'}>
        <rect x="48" y="17" width="76" height="57" rx="7" fill="var(--bench)" opacity=".7"/>
        <rect x="46" y="14" width="76" height="57" rx="7" fill="var(--bench)" strokeWidth="1.6"/>
        <rect x="46" y="14" width="76" height="57" rx="7" fill={`url(#${id})`} stroke="none"/>
        <path d="M52 21h2m3 0h2m3 0h2m42 0h9" strokeWidth="2" opacity=".8"/>
        <g transform="translate(66 27)"><Icon name={glyph} size={36}/></g>
      </g>
    </g>
  </svg>;
}

export function Participant({node,open}:{node:Component;open(id:string):void}) {
  return <button type="button" className="participant" data-layer={node.layer}
    aria-label={'Inspect '+node.title} title={'Inspect '+node.title} onClick={()=>open(node.id)}>
    <Machine type={node.componentType} glyph={symbols[node.componentType]}/>
    <span><BreakableName name={node.shortTitle}/></span>
    <small>{layerLabels[node.layer][0]}</small>
  </button>;
}
