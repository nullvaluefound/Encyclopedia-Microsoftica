import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { automationResult, checkboxState, controlProperties, layers, patterns, progressRange, properties } from '../../domain/automation-model.ts';
import { Icon } from './Icon';
import '../styles/automation-figures.css';

type Picture=Drawing<'automation'>;
type Choice={chosen:Picture['chosen']};
function ChoicePair({labels,current,change}:{labels:[string,string];current:boolean;change(value:boolean):void}){
  return <div className="figure-choices">
    {labels.map((label,i)=><button type="button" key={label} onClick={()=>change(i===1)} aria-pressed={current===(i===1)}>{label}</button>)}
  </div>;
}
function Property({chosen}:Choice){
  const [fr,set]=useState(false);
  const values=properties(fr);
  return <>
    <ChoicePair labels={['English','French']} current={fr} change={set}/>
    <div className="uia-facts" role="status">
      {controlProperties.map((name,i)=><div key={name} data-active={i===chosen}>
        <span>{name}</span><b lang={fr&&i===0?'fr':'en'}>{values[i]}</b>
      </div>)}
    </div>
    <small>Only Name changes when this example switches languages. The code uses English.</small>
  </>;
}

function Pattern({chosen}:Choice){
  const [follow,set]=useState(false);
  const [control,pattern,property,value]=patterns[chosen];
  return <>
    <div className="uia-contract">
      <b>{control}</b>
      <Icon name="next"/>
      <b>{pattern}</b>
    </div>
    <ChoicePair labels={['Pattern','Later property']} current={follow} change={set}/>
    <div className="chip-readout" role="status">
      <b>{follow?property:pattern+' interface'}</b>
      <span>{follow?'Example value · '+value:'The first query returns a pattern object.'}</span>
    </div>
  </>;
}

function Toggle({chosen}:Choice){
  const [disabled,set]=useState(false);
  const {name,parks,roads}=checkboxState(chosen);
  return <>
    <div className="uia-facts">
      <div><span>Road labels</span><b>{roads?'On':'Off'}</b></div>
      <div><span>Park labels</span><b>{parks?'On':'Off'}</b></div>
    </div>
    <div className="uia-label" role="status">
      <span aria-hidden="true" data-state={name}>{roads?(parks?'✓':'−'):''}</span>
      <b>{name}</b>
      <span>{disabled?'Disabled':'Enabled'}</span>
    </div>
    <ChoicePair labels={['Enabled','Disabled']} current={disabled} change={set}/>
    <small>Changing IsEnabled here leaves the three-state result intact.</small>
  </>;
}
function Selection({chosen}:Choice){
  const [whole,set]=useState(false);
  const item=layers[chosen];
  return <>
    <ChoicePair labels={['Item','Container']} current={whole} change={set}/>
    <div className="uia-facts">
      {layers.map((row,i)=><div key={row.name} data-active={whole?row.selected:i===chosen}>
        <span>{row.name}</span><b>{row.selected?'Selected':'Clear'}</b>
      </div>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{whole?'Selection':'SelectionItem · '+item.name}</b>
      <span>{whole?layers.filter(row=>row.selected).map(row=>row.name).join(' + '):'IsSelected · '+item.selected}</span>
    </div>
  </>;
}

function Range({chosen}:Choice){
  const [zero,set]=useState(false);
  const {position,start,end,width,offset,percent}=progressRange(chosen,zero);
  return <>
    <ChoicePair labels={['Original scale','Start at zero']} current={zero} change={set}/>
    <div className="uia-range">
      <span>{start}</span>
      <progress max={width} value={offset} aria-label="Example task" aria-valuetext={percent+'% complete'}/>
      <span>{end}</span>
    </div>
    <div className="chip-readout" role="status">
      <b>{position} − {start} = {offset} units</b>
      <span>{offset} / {width} · {percent}% complete</span>
    </div>
    <small>Moving both endpoints and the value by the same amount leaves the percentage unchanged.</small>
  </>;
}

export function AutomationFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <div className="uia-figure">
    <span className="sr">{automationResult(picture)}</span>
    {scene==='property'?<Property chosen={chosen}/>:scene==='pattern'?<Pattern chosen={chosen}/>:scene==='toggle'?
      <Toggle chosen={chosen}/>:scene==='selection'?<Selection chosen={chosen}/>:<Range chosen={chosen}/>}
  </div>;
}
