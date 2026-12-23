import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {allocatedBytes,baseRecord,candidates,clusterBytes,compareFile,features,filecapsResult,files,finalNames,names,pathStyles,volumes} from '../../domain/filecaps-model.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/filecaps-figures.css';

type Picture=Drawing<'filecaps'>;
type Choice={chosen:Picture['chosen']};

function Capabilities({chosen}:Choice){
  const [bit,change]=useState(0);
  const feature=features[bit]??features[0];
  const matches=volumes.filter(row=>row.flags&feature.bit);
  return <>
    <ExploreOptions title="Which volumes support this feature?" labels={features.map(f=>f.label)} active={bit} choose={change}/>
    <div className="fc-table">
      {volumes.map((row,i)=><div key={row.label} data-source={i===chosen}>
        <b>{row.label}</b>
        <span>{i===chosen?'Selected':i===3?'Extra sample':'Compare'}</span>
        <strong data-match={!!(row.flags&feature.bit)}>{row.flags&feature.bit?'Yes':'No'}</strong>
      </div>)}
    </div>
    <code>{feature.name} · 0x{feature.bit.toString(16).padStart(8,'0')}</code>
    <Readout label={matches.map(row=>row.label).join(' and ')+' · bit set'}>{feature.note}</Readout>
  </>;
}

function Allocation({chosen}:Choice){
  const [slot,change]=useState(0);
  const file=files[chosen];
  const occupied=file.allocated[slot];
  const start=slot*clusterBytes;
  const end=Math.min(start+clusterBytes,file.length);
  const difference=allocatedBytes(file)-file.length;
  return <>
    <div className="fc-file">
      <span>Logical span · {file.length} B</span>
      <div aria-hidden="true">
        {file.allocated.map((backed,i)=>{
          const offset=i*clusterBytes;
          const width=Math.min(1,(file.length-offset)/clusterBytes);
          return <span key={offset} data-here={i===slot} data-hole={!backed}>
            <i style={{width:width*100+'%'}}/><b>{backed?i+1:'0'}</b>
          </span>;
        })}
      </div>
      <small>{allocatedBytes(file)} B allocated · {difference>0?'+':''}{difference} B difference</small>
    </div>
    <ExploreOptions title="Inspect a 4 KiB cluster" labels={Array.from({length:file.allocated.length},(_,i)=>'#'+(i+1))} active={slot} choose={change}/>
    <Readout label={start+'–'+(end-1)+' · '+(occupied?'Allocated':'Sparse hole')}>
      {!occupied?'The whole interval reads as zeros. The sample has no backing cluster for this range.':
        end-start===clusterBytes?'All 4,096 bytes of this allocated cluster fall inside the logical length.':
          (end-start)+' bytes fall inside the file. The remaining '+(start+clusterBytes-end)+' are past its end.'}
    </Readout>
  </>;
}

function Spellings({chosen}:Choice){
  const [step,select]=useState(2);
  const [capacity,adjust]=useState(33);
  const [from,to]=names[chosen];
  const first=from.split('\\');
  const parts=to.split('\\');
  const changed=first.filter((part,i)=>i<=step&&part!==parts[i]).length;
  const fits=capacity>to.length;
  return <>
    <ExploreOptions title="Resolve in order" labels={['Original','Folder','File']} active={step} choose={select}/>
    <div className="fc-token">
      {first.map((part,i)=><span key={part} data-changed={i<=step&&part!==parts[i]}>
        {i>0?'\\':''}{i<=step?parts[i]:part}
      </span>)}
    </div>
    <small>{changed} of 2 names changed · capacity applies to the complete result</small>
    <label>Wide characters available · {capacity}
      <input type="range" min="10" max="40" value={capacity} onChange={e=>adjust(Number(e.currentTarget.value))}/>
    </label>
    <Readout label={fits?'Copied · '+to.length+' returned':'Needs '+(to.length+1)+' · retry'}>
      {fits?'The path fits, including its final null. The return count omits that null.':
        'The required capacity includes one final null. The full path is not available in the short buffer.'}
    </Readout>
  </>;
}

function Target({chosen}:Choice){
  const [style,choose]=useState<number>(chosen);
  const suffix=finalNames[2];
  const name=finalNames[style]??suffix;
  const prefix=name.slice(0,-suffix.length);
  return <>
    <div className="fc-origin">Open C:\Desk\icon.png <span>↳ Target on R</span></div>
    <ExploreOptions title="Show the target with" labels={pathStyles} active={style} choose={choose}/>
    <div className="fc-token">{prefix&&<span data-changed="true">{prefix}</span>}<span>{suffix}</span></div>
    <Readout label={name.length+' characters · '+suffix.length+' in common'}>
      {!prefix?'The suffix alone leaves the volume unspecified.':
        'Only the highlighted volume prefix changes. The folder and file still describe the same open target.'}
    </Readout>
  </>;
}

function Identity({chosen}:Choice){
  const [field,choose]=useState(0);
  const mistaken=candidates.find(row=>compareFile(row,field)!==compareFile(row));
  return <>
    <ExploreOptions title="Compare the original with each handle" labels={['Both fields','Volume only','ID only']} active={field} choose={choose}/>
    <div className="fc-table">
      {[baseRecord,...candidates].map((row,i)=>{
        const candidate=candidates[i-1];
        const match=candidate&&compareFile(candidate,field);
        return <div key={row.name} data-source={i===chosen+1}>
          <b>{row.name}</b>
          <span>Vol <em data-used={field!==2}>{row.volume}</em> · ID <em data-used={field!==1}>{row.id}</em></span>
          <strong data-match={candidate?!!match:undefined}>{candidate?match?'Match':'Differs':'Original'}</strong>
        </div>;
      })}
    </div>
    <Readout label={mistaken?'False match · '+mistaken.name:'One match · Link'}>
      {field===1?'The copy is on the same volume. Its file ID is different.':
        field===2?'Another volume uses the same identifier A. Its serial number differs.':
          'Only the second hard link has the original’s volume number and file ID. Each letter represents all 16 bytes.'}
    </Readout>
  </>;
}

export function FileCapsFigure({picture}:{picture:Picture}){
  const Component={flags:Capabilities,size:Allocation,names:Spellings,path:Target,identity:Identity}[picture.scene];
  return <div className="filecaps-figure"><Probe summary={filecapsResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
