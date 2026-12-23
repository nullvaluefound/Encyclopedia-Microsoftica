import {useState} from 'react';
import {attached,capacities,desktops,deskName,moments,programs,property,required,stations,threads,units,userdeskResult} from '../../domain/userdesk-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import {Icon} from './Icon';
import '../styles/userdesk-figures.css';

type Picture=Drawing<'userdesk'>;
type Choice={chosen:Picture['chosen']};

function Group({chosen}:Choice){
  const [column,pick]=useState(0);
  const field=column?'pid':'session';
  const key=programs[chosen][field];
  const matched=programs.filter(row=>row[field]===key);
  return <>
    <div className="ds-records">
      <div><span>Program</span><span>PID</span><span>Session</span></div>
      {programs.map((row,index)=><div key={row.pid} data-match={row[field]===key}>
        <span>{index===chosen?'▸ ':''}{row.name}</span>
        <b data-key={!!column&&row.pid===key}>{row.pid}</b>
        <b data-key={!column&&row.session===key}>{row.session}</b>
      </div>)}
    </div>
    <ExploreOptions title="Group the records by" labels={['Session','PID']} active={column} choose={pick}/>
    <Readout label={(column?'PID ':'Session ')+key+' · '+matched.map(item=>item.name).join(' + ')}>
      {column?'One program in this snapshot has that process ID.':matched.length===1?
        'Only one of the three programs runs in this session. The ID alone cannot tell you whether the connection is remote.':
        'Two different programs are running inside one user session. Their process IDs stay distinct.'}
    </Readout>
  </>;
}

function Console({chosen}:Choice){
  const [view,change]=useState(0);
  const now=attached[chosen];
  const caller=programs[0].session;
  return <>
    <div className="ds-handoff">
      <div><Icon name="pc" size={22}/>Physical console</div>
      <svg viewBox="0 0 270 38" aria-hidden="true" preserveAspectRatio="none">
        {[45,135,225].map((x,index)=><path key={x} data-current={chosen===index}
          d={'M135 1 V7 Q135 15 '+(x===135?135:x<135?127:143)+' 15 H'+x+' V37'}/>)}
      </svg>
      <div>{moments.map((moment,index)=>{
        const id=attached[index];
        return <span key={moment} data-current={chosen===index}>
          <small>{moment}</small><b>{id!=null?'Session '+id:'None'}</b>
        </span>;
      })}</div>
    </div>
    <ExploreOptions title="Interpret the selected moment" labels={['Raw return','Compare caller']} active={view} choose={change}/>
    <Readout label={view?'Caller '+caller+' · '+(now===null?'no comparison':now===caller?'match':'other session'):
      'DWORD · '+(now===null?'0xFFFFFFFF':now)}>
      {view?'The viewer stays in session 2. '+(now===null?'The special value has no session to compare.':'Only the console attachment changes.'):
        now===null?'All bits are set. Handle this special result before comparing ordinary numbers.':'This value identifies the session attached at one instant.'}
    </Readout>
  </>;
}

function Station({chosen}:Choice){
  const [field,change]=useState(0);
  const prop=field===0?'name':field===1?'session':'label';
  const current=stations[chosen];
  const matches=stations.filter(s=>s[prop]===current[prop]);
  return <>
    <div className="ds-houses">
      {[2,7].map(id=><div key={id}>
        <span>Session {id}</span>
        {stations.filter(s=>s.session===id).map(s=><div key={s.label} data-match={current[prop]===s[prop]}>
          <b>{s.label===current.label?'▸ ':''}{s.name}</b>
          <small>{s.interactive?'Interactive':'Background'}</small>
          <span><Icon name="copy" size={14}/>Clipboard {s.label}</span>
        </div>)}
      </div>)}
    </div>
    <ExploreOptions title="Show stations with the same" labels={['Name','Session','Clipboard']} active={field} choose={change}/>
    <Readout label={matches.map(s=>s.label).join(' + ')+' · '+matches.length+(matches.length===1?' match':' matches')}>
      {field===2?'Each station here has its own clipboard. The diagram omits any redirection.':
        field===1?'A session can contain a station for background work in addition to its interactive station.':
        'Both interactive stations use the name WinSta0. Reports is the example background station.'}
    </Readout>
  </>;
}

function Thread({chosen}:Choice){
  const [view,change]=useState(0);
  const {desktop,tid}=threads[chosen];
  const current=view?desktops[0]:desktop;
  const members=threads.filter(t=>t.desktop===current).map(t=>t.name);
  return <>
    <div className="ds-desktops">
      <span>Session 2 · WinSta0</span>
      <div className="figure-pair">
        {desktops.map(desk=><div key={desk.label} data-active={desk===current}>
          <b>{desk.name}</b>
          <small>{desk.active?'Receives input':'Inactive'}</small>
          {threads.filter(t=>t.desktop===desk).map(row=><span key={row.tid}>
            {row.tid===tid?'▸ ':''}{row.name} · {row.tid}
          </span>)}
        </div>)}
      </div>
    </div>
    <ExploreOptions title="Locate a desktop" labels={['Thread assignment','Current input']} active={view} choose={change}/>
    <Readout label={current.name+' · '+members.join(' + ')}>
      {view?'Default receives input in this snapshot. An assignment alone cannot tell you that.':
        'TID '+tid+' uses '+desktop.name+'. '+(desktop.active?'The two threads here have different IDs.':'A thread can be assigned to an inactive desktop.')}
    </Readout>
  </>;
}

function Name({chosen}:Choice){
  const [unit,pick]=useState(units);
  const capacity=capacities[chosen];
  const {fits,copied}=property(capacity);
  return <>
    <div className="ds-units">
      <span>Required name · {required} bytes</span>
      <div aria-hidden="true">{[...deskName,'0'].map((letter,index)=><b key={letter}
        data-special={index===units-1} data-match={unit===index+1}>{letter}</b>)}</div>
      <span>Received · {copied} of {capacity} bytes</span>
      <div aria-hidden="true">{[...deskName,'0'].map((letter,index)=><b key={letter}
        data-missing={2*(index+1)>capacity} data-match={unit===index+1}>{fits?letter:'·'}</b>)}</div>
    </div>
    <label>Inspect a UTF-16 unit
      <input type="range" min={1} max={units} step={1} value={unit}
        onChange={e=>pick(Number(e.currentTarget.value))}/>
    </label>
    <Readout label={'Unit '+unit+' · '+(unit===units?'ending zero':deskName[unit-1])+' · bytes '+(unit*2-1)+'–'+unit*2}>
      {fits?'The whole record is available. '+(capacity-required)+' bytes remain unused.':
        (unit*2>capacity?'This unit extends beyond the buffer. ':'This unit alone would fit. ')+'The property must fit as a whole, so no bytes are copied.'}
    </Readout>
  </>;
}

export function UserDeskFigure({picture}:{picture:Picture}){
  const Scene={group:Group,console:Console,station:Station,thread:Thread,name:Name}[picture.scene];
  return <div className="userdesk-figure"><Probe summary={userdeskResult(picture)}>
    <Scene chosen={picture.chosen}/>
  </Probe></div>;
}
