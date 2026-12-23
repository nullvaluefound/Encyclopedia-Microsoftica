import {useState} from 'react';
import {controls,describe,lookup,wintreeResult} from '../../domain/wintree-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/wintree-figures.css';

type Name=Parameters<typeof describe>[0];

export function WinTreeFigure({picture}:{picture:Drawing<'wintree'>}){
  const [scope,setScope]=useState(0);
  const [focus,inspect]=useState<Name|null>(null);
  const {path,result,note}=lookup(picture,scope===1);
  function cell(name:Name){
    const control=controls.find(c=>c.name===name);
    const step=path.indexOf(name);
    const selected=name===focus;
    return <button type="button" aria-label={'Inspect '+name} aria-pressed={selected}
      data-route={step>=0} data-destination={step===path.length-1} onClick={()=>inspect(selected?null:name)}>
      {step>=0&&<b>{step+1}</b>}<span>{name}{control&&<small>{control.id}</small>}</span>
    </button>;
  }
  return <div className="wintree-figure">
    <Probe summary={wintreeResult(picture)}>
      <span>Numbered route · select a window to inspect</span>
      <div className="wr-tree">
        <div className="wr-frame">{cell('Frame')}{cell('Help')}</div>
        <div className="wr-owner" data-active={path.includes('Find')&&path.includes('Frame')}>↑ owner</div>
        <div className="wr-find">{cell('Find')}
          <div className="wr-panel">{cell('Panel')}
            <div>{cell('Term')}{cell('Go')}</div>
          </div>
        </div>
      </div>
      {picture.scene==='item'&&<ExploreOptions title="Compare the same control ID" labels={['Panel','Frame']} active={scope}
        choose={n=>{setScope(n);inspect(null);}}/>}
      <Readout label={focus?'Inspecting '+focus:result}>{focus?describe(focus):note}</Readout>
    </Probe>
  </div>;
}
