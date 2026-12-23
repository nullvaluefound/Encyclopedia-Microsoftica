import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { accessviewResult, ownerLabels, listStorage, aclCounts, indexAt, entries, mapped, fileGroups } from '../../domain/accessview-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/accessview-figures.css';

type Picture=Drawing<'accessview'>;
type Chosen={chosen:0|1|2};
function Owner({chosen}:Chosen){
  const [show,set]=useState(1);
  const present=chosen!==2;
  return <>
    <div className="permission-fields">
      <div><span>Call</span><b>TRUE</b></div>
      <div><span>Owner SID</span><b>{present?ownerLabels[chosen]:'NULL'}</b></div>
      <div data-focus={!!show}><span>Defaulted</span><b>{!present?'Skip':!show?'Pending':chosen===0?'False':'True'}</b></div>
    </div>
    <ExploreOptions title="Output to inspect" labels={['Owner','Flag']} active={show} choose={set}/>
    <Readout label={present?(show?'Flag available':'SID present'):'No owner available'}>
      {present?(show?'Check the flag after verifying that there is an owner SID.':'The teaching viewer already knows this SID’s label.'):
        'The missing SID makes the flag unavailable. A successful call can return an empty owner field.'}
    </Readout>
  </>;
}
function Presence({chosen}:Chosen){
  const [index,show]=useState<number>(chosen);
  return <>
    <div className="permission-fields">
      <div><span>Field present</span><b>{index===2?'False':'True'}</b></div>
      <div data-focus={index===1}><span>List pointer</span><b>{['Valid ACL','NULL','Skip'][index]}</b></div>
      <div data-focus={index===0}><span>Entry count</span><b>{index===0?'0':'Skip'}</b></div>
    </div>
    <ExploreOptions title="DACL field" labels={['Empty','Null','Absent']} active={index} choose={show}/>
    <Readout label={['No grants in this list','Review required','Field unavailable'][index]}>
      {['Only this sample contains an actual ACL. It has no entries.','A null DACL permits broad discretionary access. Stop and flag the unexpected state.','The other outputs are unavailable. Report the missing field.'][index]}
    </Readout>
  </>;
}
function Capacity({chosen}:Chosen){
  const [index,set]=useState(0);
  const size=([96,128,160] as const)[index]??96;
  const {count,used,free}=listStorage(aclCounts[chosen],size);
  const width=(n:number)=>n/size*100+'%';
  return <>
    <div className="permission-memory" aria-hidden="true">
      <span style={{width:width(8)}}/>
      {[0,1,2].slice(0,count).map(id=><b key={id} style={{width:width(24)}}>{id}</b>)}
      <i style={{width:width(free)}}/>
    </div>
    <div className="permission-fields">
      <div><span>Header</span><b>8 B</b></div>
      <div><span>{count===1?'One entry':count+' entries'}</span><b>{24*count} B</b></div>
      <div data-focus="true"><span>Unused</span><b>{free} B</b></div>
    </div>
    <ExploreOptions title="Allocated bytes" labels={['96','128','160']} active={index} choose={set}/>
    <Readout label={used+' used · '+free+' free'}>
      {count+' × 24 + 8 = '+used+' bytes. Changing capacity alone leaves the rules and their count unchanged.'}
    </Readout>
  </>;
}
function Entry({chosen}:Chosen){
  const [header,set]=useState(0);
  const index=indexAt[chosen],item=entries[index];
  return <>
    <div className="permission-fields">
      {entries.map((row,i)=><div key={row.name} data-focus={index===i}>
        <span>{index===i?'→ ':''}{i} · {header?row.type:row.name}</span>
        <b>{header?row.origin+' · 24 B':row.type}</b>
      </div>)}
    </div>
    <ExploreOptions title="Fields" labels={['Trustee','Header']} active={header} choose={set}/>
    <Readout label={'Index '+index+' · '+item.type}>
      {header?'Type, flags and size come from the header. The sample origin follows the inherited flag.':
        item.name+' is the group named by this rule. The viewer has not evaluated a request.'}
    </Readout>
  </>;
}
function Generic({chosen}:Chosen){
  const [index,set]=useState<number>(chosen===0?2:0);
  const list=mapped[chosen],other=mapped[index]??mapped[0];
  const distinct=[...new Set([...list,...other])];
  return <>
    <ExploreOptions title="Compare the named rights with" labels={['Read','Write','Execute']} active={index} choose={set}/>
    <table className="permission-matrix">
      <thead><tr><th>Operation</th><th>{fileGroups[chosen]}</th><th>{fileGroups[index]}</th></tr></thead>
      <tbody>{distinct.map(name=><tr key={name}>
        <th scope="row">{name}</th>
        <td>{list.some(n=>n===name)?'Yes':'—'}</td><td>{other.some(n=>n===name)?'Yes':'—'}</td>
      </tr>)}</tbody>
    </table>
    <Readout label="Named groups in each file mapping">
      Standard read, write and execute have different names for READ_CONTROL. These columns describe requests only.
    </Readout>
  </>;
}

export function AccessControlFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'owner':return <Owner chosen={chosen}/>;
      case 'presence':return <Presence chosen={chosen}/>;
      case 'capacity':return <Capacity chosen={chosen}/>;
      case 'entry':return <Entry chosen={chosen}/>;
      case 'generic':return <Generic chosen={chosen}/>;
    }
  }
  return <Probe summary={accessviewResult(picture)??''}>{panel()}</Probe>;
}
