import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { changes, dataBytes, enumerateSettings, expandTemplate, firstMatch, measureKey, registryView, settingsResult } from '../../domain/settings-model.ts';
import { Icon } from './Icon';
import '../styles/settings-figures.css';

type Picture=Drawing<'settings'>;
type Choice={chosen:Picture['chosen']};

function View({chosen}:Choice){
  const [shared,set]=useState(false);
  const {width,layout,choice}=registryView(chosen,shared);
  return <>
    <div className="figure-choices">
      <button type="button" aria-pressed={!shared} onClick={()=>set(false)}>Redirected key</button>
      <button type="button" aria-pressed={shared} onClick={()=>set(true)}>Shared key</button>
    </div>
    <div className="reg-lanes">
      <span>32-bit process · {chosen?width+'-bit flag':'default'}</span>
      {shared?<b>Shared storage</b>:<>
        <b data-on={width===32}>32-bit · Compact</b>
        <b data-on={width===64}>64-bit · Wide</b>
      </>}
    </div>
    <div className="chip-readout" role="status">
      <b>{choice} · {shared?'shared key':width+'-bit view'}</b>
      <span>Later query → {layout}</span>
    </div>
    <small>The code opens the redirected example. Try the same selection on a shared key.</small>
  </>;
}
function KeyInfo({chosen}:Choice){
  const [data,set]=useState(false);
  const key=measureKey(chosen);
  const max=data?key.bytes:key.chars;
  return <>
    <div className="reg-tree">
      <b>{chosen?'Settings / ':''}{key.label}</b>
      <span>Children · {key.children.join(' and ')||'None'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" aria-pressed={!data} onClick={()=>set(false)}>Name length</button>
      <button type="button" aria-pressed={data} onClick={()=>set(true)}>Data bytes</button>
    </div>
    {key.values.map(item=>{
      const count=data?dataBytes(item):item.name.length;
      return <div key={item.name} className="reg-bars" data-max={count===max}>
        <b>{item.name}</b>
        <i aria-hidden="true"><i style={{width:count*10+'%'}}/></i>
        <span>{count}{data?' B':' chars'}</span>
      </div>;
    })}
    <div role="status" className="chip-readout"><b>{!max?'No values':data?'Largest data · '+max+' bytes':
      'Name capacity · '+(max+1)+' characters'}</b>
      <span>{!max?'No buffers needed in this snapshot.':data?'Use the byte count as reported.':'Add one slot for the terminating zero.'}</span>
    </div>
  </>;
}
function List({chosen}:Choice){
  const [reverse,set]=useState(false);
  const entries=enumerateSettings(reverse);
  const entry=entries[chosen];
  return <>
    <div className="reg-order">
      {[...entries,undefined].map((item,i)=><div key={item?.name??'end'} data-on={i===chosen}>
        <span>Index {i}</span><b>{item?.name??'End'}</b>
        <small>{item?.type??'No entry'}</small>
      </div>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{entry?entry.name+' → '+entry.data:'ERROR_NO_MORE_ITEMS'}</b>
      <span>{entry?entry.name.length+' name characters · '+dataBytes(entry)+' data bytes':'There is no third value.'}</span>
    </div>
    <button type="button" onClick={()=>set(!reverse)}><Icon name="swap" size={16}/>
      {reverse?'Restore snapshot order':'Compare another order'}</button>
    <small>The code uses the snapshot order. The comparison keeps the index fixed while the entries trade places.</small>
  </>;
}
function Expand({chosen}:Choice){
  const [shelf,set]=useState('Books');
  const result=expandTemplate(chosen,shelf);
  return <>
    <span>Stored template</span>
    <code className="reg-template"><b>{result.name}</b>{result.rest}</code>
    <div className="figure-choices">
      {['Books','Library'].map(value=><button type="button" key={value} aria-pressed={shelf===value} onClick={()=>set(value)}>
        SHELF = {value}</button>)}
    </div>
    <code className="reg-template"><b>{result.replacement}</b>{result.rest}<i>NUL</i></code>
    <div className="chip-readout" role="status">
      <b>{result.size} slots used · {32-result.size} spare</b>
      <span>{result.known?'Matched SHELF without regard to case.':'UNKNOWN is missing from both environments.'}</span>
    </div>
    <small>The example runs with SHELF = Books. Compare the same template with a different value.</small>
  </>;
}
function Notice({chosen}:Choice){
  const {change,name,watch}=firstMatch(chosen);
  const [at,set]=useState(0);
  return <>
    <b>{watch.subtree?'Entire subtree':'Parent key'} · {watch.kind==='name'?'subkey names':'value changes'}</b>
    <div className="reg-edits">
      {changes.map((edit,i)=><div key={edit.name} data-done={at>i}>
        <span>{i+1} · {edit.key} / {edit.name}</span>
        <b data-hit={at>i&&change===i+1}>{at<=i?'Pending':i+1===change?'Signal':i+1>change?'Unarmed':'No match'}</b>
      </div>)}
    </div>
    <div className="chip-readout" role="status">
      <b>{!at?'Watch armed':at<change?'Waiting for a match':at===change?'Signal · '+name:'No new signal'}</b>
      <span>{at>=change?'This watch completed at change '+change+'. Register again for more changes.':'One matching change completes the watch.'}</span>
    </div>
    <div className="figure-choices">
      <button type="button" disabled={!at} onClick={()=>set(0)}>Start over</button>
      <button type="button" disabled={at===3} onClick={()=>set(at+1)}>Next change<Icon name="next" size={14}/></button>
    </div>
  </>;
}
export function SettingsFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <div className="reg-figure">
    <span className="sr">{settingsResult(picture)}</span>
    {scene==='view'?<View chosen={chosen}/>:scene==='counts'?<KeyInfo chosen={chosen}/>:scene==='list'?
      <List chosen={chosen}/>:scene==='expand'?<Expand chosen={chosen}/>:<Notice chosen={chosen}/>}
  </div>;
}
