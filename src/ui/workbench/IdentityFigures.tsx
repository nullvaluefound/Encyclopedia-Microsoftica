import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {applications,bits,counts,formats,identityResult,profiles,records,sidBytes,spellings} from '../../domain/identity-model.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import {Icon} from './Icon';
import '../styles/identity-figures.css';

type Picture=Drawing<'identity'>;
type Choice={chosen:Picture['chosen']};

function Spelling({chosen}:Choice){
  const [mask,select]=useState<number>(chosen);
  const [space,adjust]=useState(19);
  const name=spellings[mask]??'';
  const length=name.length;
  const fits=length<space;
  return <>
    <div className="ident-badge"><Icon name="user" size={24}/><div><small>One domain account</small><b>{name}</b></div></div>
    <ExploreOptions title="Show the same principal as" labels={formats} active={mask} choose={select}/>
    <div className="ident-letters" aria-hidden="true">
      {Array.from({length:20},(_,cell)=>cell).map(cell=>
        <span key={cell} data-place={cell>=space?'outside':cell<length?'text':cell===length?'end':'spare'}>
          {name[cell]??(cell===length?'0':'·')}</span>)}
    </div>
    <label>Wide characters available · {space}
      <input type="range" min="5" max="20" value={space} onChange={e=>adjust(+e.currentTarget.value)}/>
    </label>
    <Readout label={fits?length+' copied · '+(length+1)+' slots used':'More space needed · '+(length+1)+' slots'}>
      {fits?'A final null fits in the next position. The count on success leaves it out.':
        'The shaded positions fall outside the proposed buffer. The whole name must fit together with its terminator.'}
    </Readout>
  </>;
}

function Fields({chosen}:Choice){
  const [count,adjust]=useState<number>(counts[chosen]);
  const [at,select]=useState(0);
  const shown=at>count?0:at;
  const length=sidBytes(count);
  const fields=Array.from({length:count},(_,i)=>i+1);
  return <>
    <div className="ident-sid">
      <svg viewBox="0 0 292 48" role="img" aria-label={'8 fixed bytes then '+count+' groups of 4 bytes'}>
        {[0,...fields].map(field=>{
          const left=field?8+(field-1)*4:0;
          const width=field?4:8;
          const x=2+left*9;
          return <g key={field} data-lit={shown===field}>
            <rect x={x} y="4" width={width*9-3} height="27" rx="3"/>
            <text x={x+(width*9-3)/2} y="22">{field?'#'+field:'Fixed'}</text>
            <text x={x+2} y="45">{left}</text>
          </g>;
        })}
        <text x={2+length*9-4} y="45">{length}</text>
      </svg>
    </div>
    <label>Subauthorities · {count}
      <input type="range" min="1" max="6" value={count} onChange={e=>{adjust(+e.currentTarget.value);select(0);}}/>
    </label>
    <ExploreOptions title="Inspect a byte range" labels={['Fixed',...fields.map(i=>'#'+i)]} active={shown} choose={select}/>
    <Readout label={'8 + '+count+' × 4 = '+length+' bytes'}>
      {shown?'Field '+shown+' occupies bytes '+(8+(shown-1)*4)+'–'+(7+shown*4)+'. Its numeric value does not change the width.':
        'Bytes 0–7 hold the revision (1), count (1) and identifier authority (6). Numbers under the blocks are offsets.'}
    </Readout>
  </>;
}

function Groups({chosen}:Choice){
  const [rule,choose]=useState(0);
  const current=records[chosen];
  const states=records.map(row=>rule===2?row.deny:row.allow);
  return <>
    <ExploreOptions title="Which group can participate?" labels={['Membership','Allow rule','Deny rule']} active={rule} choose={choose}/>
    <div className="ident-comparison">
      {records.map((row,i)=><div key={row.group} data-snapshot={i===chosen}>
        <b>{row.group}</b><span>{row.mode}</span>
        <strong data-good={states[i]}>{states[i]?'Yes':'No'}</strong>
      </div>)}
    </div>
    <Readout label={current.group+' · '+(states[chosen]?'qualifies':'does not qualify')}>
      {rule===0?'Membership requires an enabled SID. Each row represents a successful query.':
        rule===1?'Only the enabled group can supply an allowance. This looks at eligibility for one rule.':
        'Both enabled and deny-only groups can match a denial. Disabled groups without the deny-only attribute are ignored.'}
    </Readout>
  </>;
}

function Elevation({chosen}:Choice){
  const [field,choose]=useState(0);
  const values=applications.map(row=>field===0?row.account:field===1?String(row.field):'Success');
  const matching=values.filter(v=>v===values[chosen]).length;
  return <>
    <ExploreOptions title="Compare the three snapshots by" labels={['Account type','Elevation field','API status']} active={field} choose={choose}/>
    <div className="ident-comparison">
      {applications.map((row,i)=><div key={row.label} data-snapshot={i===chosen}>
        <b>{row.label}</b><span>{values[i]}</span>
        <strong data-good={values[i]===values[chosen]}>{values[i]===values[chosen]?'Match':'Differs'}</strong>
      </div>)}
    </div>
    <Readout label={matching+' of 3 match · '+applications[chosen].label}>
      {field===0?'The administrator’s desktop and the approved app belong to the same account.':
        field===1?'Only the approved app reports elevation. An ordinary desktop app can report zero under either account type.':
        'All queries succeed, including those returning zero in the elevation field.'}
    </Readout>
  </>;
}

function Profile({chosen}:Choice){
  const [sample,select]=useState(0);
  const profile=profiles[sample]??profiles[0];
  return <>
    <ExploreOptions title="Compare profile properties" labels={profiles.map(p=>p.label)} active={sample} choose={select}/>
    <div className="ident-comparison">
      {bits.map((label,i)=><div key={label} data-snapshot={i===chosen}>
        <b>{label}</b><span>{i===chosen?'Tested bit':''}</span>
        <strong data-good={profile.flags[i]}>{profile.flags[i]?'Set':'Clear'}</strong>
      </div>)}
    </div>
    <Readout label={bits[chosen]+' · '+profile.flags[chosen]}>{profile.after}</Readout>
  </>;
}

export function IdentityFigure({picture}:{picture:Picture}){
  const Component={name:Spelling,size:Fields,groups:Groups,elevation:Elevation,profile:Profile}[picture.scene];
  return <div className="identity-figure"><Probe summary={identityResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
