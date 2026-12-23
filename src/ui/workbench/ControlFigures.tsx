import { useState, type ReactNode } from 'react';
import {
  affinity, bindingPhases, callers, controlTree, handles, listeners, modes, visualChildren, widths,
} from '../../domain/control-model.ts';
import type { Drawing } from '../../domain/illustration.ts';
import { Icon } from './Icon';

type Demo=Drawing<'controls'>;
type Choice={chosen:Demo['chosen']};
function Pick<T extends string|number>({values,chosen,select,group,suffix='',prefix=''}:{
  values:readonly T[];chosen:T;select:(value:T)=>void;group:string;suffix?:string;prefix?:string;
}){
  return <fieldset className="figure-choices" aria-label={group}>
    {values.map(value=><button type="button" key={value} aria-label={prefix+value+suffix}
      aria-pressed={value===chosen} onClick={()=>select(value)}>{value}{suffix}</button>)}
  </fieldset>;
}
function Frame({children,title}:{children:ReactNode;title:string}){
  return <div className="desktop-frame">
    <div><span aria-hidden="true"/>{title}<i aria-hidden="true">−　□　×</i></div>
    {children}
  </div>;
}
function VisualBranches({chosen}:Choice) {
  const [view,setView]=useState('Visual');
  const [cursor,setCursor]=useState<number>(chosen);
  const logical=view==='Logical';
  const items=controlTree(logical);
  const children=visualChildren(cursor,logical);
  return <>
    <Pick group="Tree projection" values={['Visual','Logical']} chosen={view} select={value=>{
      setView(value);
      setCursor(n=>n<3?n:1);
    }}/>
    <Frame title="Save panel">
      <div className="template-frame" data-item={logical&&cursor===3?4:cursor}>
        <div><div><b>Save</b></div></div>
        <i/>
      </div>
    </Frame>
    <div className="template-rows">
      {[0,1,3,4,2].map(i=>{
        const item=items[i];
        if(!item)return null;
        const parent=item.parent===-1?undefined:items[item.parent]?.name;
        const depth=[0,1,1,2,3][i]??0;
        const count=visualChildren(i,logical).length;
        return <button key={item.name} type="button" aria-pressed={cursor===i} onClick={()=>setCursor(i)}
          data-child={cursor===item.parent} style={{paddingLeft:8+depth*13}}
          aria-label={'Inspect '+item.name+(parent?' under '+parent:'')+', '+count+' direct '+(count===1?'child':'children')}>
          {depth>0&&<span aria-hidden="true">└</span>}{item.name}<b>{count}</b>
        </button>;
      })}
    </div>
    <div role="status" className="chip-readout">
      {view} · {items[cursor]?.name} → {children.length?children.join(' and '):'no children'}
    </div>
    <small>The lab counts visual children. Select any row here to explore a level without editing your code.</small>
  </>;
}

function Slot({chosen}:Choice) {
  const [scale,change]=useState(100);
  const {width,inset,slot,px,slotPx}=widths(chosen,scale);
  return <>
    <Frame title="Document">
      <div className="slot-measure"><span>{slot} DIP slot</span></div>
      <div className="slot-track">
        <b style={{width:width/slot*100+'%'}}>Save</b>
      </div>
      <div className="slot-values"><span>{inset}</span><b>{width} DIPs</b><span>{inset}</span></div>
    </Frame>
    <b>Display scale</b>
    <Pick values={[100,125,150,200]} group="Display scale" suffix="%" chosen={scale} select={change}/>
    <div role="status" className="chip-readout">
      {width} DIPs × {scale}% = {px} px · slot {slotPx} px
    </div>
    <small>The shaded gaps mark unused space on each side. Display scale changes the physical pixel count for the same logical width.</small>
  </>;
}

function Callback({chosen}:Choice) {
  const [stop,change]=useState<number>(chosen);
  const [route,setRoute]=useState('Bubble');
  const bubble=route==='Bubble';
  const order=bubble?[0,1,2]:[2,1,0];
  return <>
    <Pick group="Compare route" values={['Bubble','Tunnel']} chosen={route} select={setRoute}/>
    <div className="callback-steps">
      {order.map((index,i)=><div key={listeners[index]}>
        {i>0&&<Icon name="down" size={16}/>}
        <button type="button" onClick={()=>change(index)} aria-pressed={stop===index}
          aria-label={'Listener '+listeners[index]}>
          <span>{i+1}</span>{listeners[index]}{index===0&&<b>Origin</b>}
        </button>
      </div>)}
    </div>
    <div role="status" className="chip-readout">
      Sender {listeners[stop]} · OriginalSource {listeners[0]}
    </div>
    <small>{bubble?'The example event travels from the button toward the root.':
      'Comparison only. A tunneling event starts at the root and travels toward the source.'}</small>
  </>;
}

function Ownership({chosen}:Choice) {
  const [caller,setCaller]=useState<typeof callers[number]>(chosen===0?'UI':'Background');
  const [handle,setHandle]=useState(handles[chosen]);
  const {required,reason,decision}=affinity(caller,handle);
  return <>
    <b>Calling thread</b>
    <Pick group="Calling thread" values={callers} chosen={caller} select={setCaller} prefix="Caller "/>
    <b>First handle available</b>
    <Pick group="First handle available" values={handles} chosen={handle} select={setHandle} prefix="Handle "/>
    <div className="affinity-path">
      <span>{caller}</span><Icon name="next" size={17}/><span>{handle==='None'?'Missing':handle}</span>
      <Icon name={handle==='None'?'close':'next'} size={17}/><span>{handle==='None'?'Wait':'UI'}</span>
    </div>
    <div role="status" className="chip-readout">
      <b>{required?'True':'False'} · {reason}</b><br/>{decision}
    </div>
    <small>Try another caller or handle here. A form handle belongs to the UI thread in this example.</small>
  </>;
}

function Binding({chosen}:Choice) {
  const mode=modes[chosen];
  const [edit,setEdit]=useState('Sent');
  const [step,change]=useState(1);
  const phases=bindingPhases(mode,edit);
  const phase=phases[step];
  if(!phase)return null;
  return <>
    <Pick group="Binding stage" values={phases.map(item=>item.id)} chosen={phase.id}
      select={id=>change(phases.findIndex(p=>p.id===id))}/>
    <Frame title={mode}>
      <div className="binding-preview">
        <div>Source<b>{phase.source}</b></div>
        <div aria-hidden="true" key={phase.id} data-flow={phase.flow}>
          {phase.flow==='none'?'×':<Icon name="next" size={24}/>}
        </div>
        <div>Field<b>{phase.field}</b></div>
      </div>
    </Frame>
    <b>Try a field edit</b>
    <Pick group="Committed field value" values={['Sent','Held','Open']} chosen={edit} prefix="Commit "
      select={t=>{setEdit(t);change(2);}}/>
    <div role="status" className="chip-readout">
      <b>Source {phase.source} · Field {phase.field}</b><br/>{phase.detail}
    </div>
    <small>The lab uses Sent. Try another value to check which side changes when you commit an edit.</small>
  </>;
}

export function ControlFigure({picture:{chosen,scene}}:{picture:Demo}){
  return <div className="control-figure" key={scene+chosen}>
    {scene==='visual'?<VisualBranches chosen={chosen}/>:scene==='arrange'?<Slot chosen={chosen}/>:
      scene==='callback'?<Callback chosen={chosen}/>:scene==='affinity'?<Ownership chosen={chosen}/>:
      <Binding chosen={chosen}/>}
  </div>;
}
