import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { buildPath, capacities, files, paths, pathsResult, volumeList, volumeName, volumeWalk } from '../../domain/path-model.ts';
import { Icon } from './Icon';
import '../styles/path-figures.css';

type Picture=Drawing<'paths'>;
type Input={chosen:Picture['chosen']};

function Build({chosen,scene}:Input&{scene:'resolve'|'join'}){
  const [base,set]=useState<'Lab'|'Desk'>('Lab');
  const {input,initial,stages,path}=buildPath(scene,chosen,base);
  const [at,seek]=useState(stages.length-1);
  const parts=stages[at]?.parts??[];
  return <>
    <span>{scene==='resolve'?'Working folder':'Base directory'}</span>
    <div className="figure-choices">
      {(['Lab','Desk'] as const).map(label=><button key={label} type="button" aria-pressed={base===label}
        onClick={()=>set(label)}>{label}</button>)}
    </div>
    <code>{initial.join('\\')} + {input}</code>
    <div className="path-fragments">{stages.map(({label},i)=>
      <button key={label} type="button" onClick={()=>seek(i)}
        aria-pressed={at===i} aria-label={label==='..'?'Parent directory':label==='.'?'Stay here':label}>
        {i>0&&<Icon name="next" size={13}/>}{label}
      </button>)}</div>
    <div className="chip-readout" role="status">
      <span>Step {at+1} of {stages.length}</span>
      <b key={parts.join('/')} className="path-reveal">{parts.length?parts.join('\\')+(parts.length===1?'\\':''):'Discard the base'}</b>
      <span>{at===stages.length-1?(scene==='resolve'?path.length+' characters · '+(path.length+1)+' slots':'Destination ready'):
        'Select the next segment to continue.'}</span>
    </div>
    <small>Switch Lab to Desk to test which results depend on the original folder. The code uses Lab.</small>
  </>;
}

function Mount({chosen}:Input){
  const steps=volumeWalk(chosen);
  const [at,seek]=useState(steps.length-1);
  const place=steps[at];
  return <>
    <code>{files[chosen]}</code>
    <div className="path-walk">{steps.map(({item,crossed,volume},i)=>
      <button type="button" key={item} data-cross={crossed} aria-pressed={at===i} onClick={()=>seek(i)}>
        <span>{crossed&&<Icon name="next" size={14}/>}{item}</span><span>{volume}</span>
      </button>)}</div>
    <div className="chip-readout" role="status">
      <span>{place?.crossed?'Enter':at===0?'Start on':'Within'} {place?.volume}</span>
      <b>{place?.root}</b>
    </div>
    <small>Pick a component to see which volume supplies it. An arrow marks a mounted folder.</small>
  </>;
}

function Guid({chosen}:Input){
  const [other,select]=useState<0|1|2>(chosen===2?1:2);
  const sample=volumeName(chosen);
  const compared=volumeName(other);
  return <>
    <span>Code · {paths[chosen]} · {sample.label}</span>
    <code>{sample.guid}</code>
    <span>Compare with</span>
    <div className="path-fragments">{([0,1,2] as const).map(index=>
      <button key={index} type="button" aria-pressed={other===index} onClick={()=>select(index)}>{paths[index]}</button>)}</div>
    <div className="chip-readout" role="status">
      <code key={other} className="path-reveal">{compared.guid}</code>
      <b>{sample.guid===compared.guid?'Same GUID path':'Different GUID paths'} · {compared.label}</b>
    </div>
    <small>These labels belong to the classroom layout. Compare the entire path.</small>
  </>;
}

function List({chosen}:Input){
  const [space,set]=useState<number>(capacities[chosen]);
  const {visible,missing,chars,required}=volumeList(space);
  return <>
    <span>{visible} characters + {required-visible} nulls</span>
    <div className="path-list" aria-hidden="true">
      {[...chars].map((ch,i)=>({ch,i})).map(({ch,i})=><b key={i} data-available={i<space} data-null={ch==='\0'}>{ch==='\0'?'NUL':ch}</b>)}
    </div>
    <label>Capacity · {space} WCHARs
      <input type="range" min={1} max={required} value={space} onChange={e=>set(e.currentTarget.valueAsNumber)}/>
    </label>
    <div className="chip-readout" role="status">
      <b>{missing?missing+' more '+(missing===1?'slot':'slots')+' needed':'Complete list'}</b>
      <span>{space<4?'First path incomplete':space<16?'First path fits':space===16?'Missing list terminator':'Both paths and the final null fit'}</span>
    </div>
    <small>Each NUL occupies a slot. The slider tests capacity only. The code offers {capacities[chosen]}.</small>
  </>;
}

export function PathFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <div className="path-figure">
    <span className="sr">{pathsResult(picture)}</span>
    {scene==='list'?<List chosen={chosen}/>:scene==='guid'?<Guid chosen={chosen}/>:scene==='mount'?
      <Mount chosen={chosen}/>:<Build scene={scene} chosen={chosen}/>}
  </div>;
}
