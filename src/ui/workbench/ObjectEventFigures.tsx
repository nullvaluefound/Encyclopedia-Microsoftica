import {useState} from 'react';
import {attempts,counts,creation,directory,findEvent,firstReady,handles,objeventResult,owners,ready,waitSets} from '../../domain/objevent-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import {Icon} from './Icon';
import '../styles/objevent-figures.css';

type Picture=Drawing<'objevent'>;
type Choice={chosen:Picture['chosen']};

function Create({chosen}:Choice){
  const [phase,change]=useState(1);
  const {key,found,mode,state}=creation[chosen];
  return <>
    <div className="ob-key">
      <span>{key} · {found}</span>
      <div><Icon name="arrow" size={18}/></div>
      <b>{!phase?'Request':!mode?'Conflict':chosen===0?'Created':'Opened'}</b>
    </div>
    <div className="figure-pair">
      <div data-active={!phase}><b>Request</b><span>manual</span><span>nonsignaled</span></div>
      <div data-active={!!phase}><b>Effective</b><span>{mode??'No event'}</span><span>{state??'No handle'}</span></div>
    </div>
    <ExploreOptions title="Inspect the call" labels={['Requested','Effective']} active={phase} choose={change}/>
    <Readout label={!phase?'Manual · nonsignaled':!mode?'ERROR_INVALID_HANDLE':chosen===1?'ERROR_ALREADY_EXISTS':'Fresh event'}>
      {!phase?'These flags describe how a new event should begin.':
        !mode?'A mutex occupies this name. It remains a mutex.':
          chosen===1?'The returned handle leads to an existing auto-reset event. Its initial settings are left alone.':
            'The name was free. The model applies both flags to the new event.'}
    </Readout>
  </>;
}

function Open({chosen}:Choice){
  const [step,change]=useState(0);
  const key=attempts[chosen];
  const match=findEvent(key);
  return <>
    <div className="ob-address">
      <span>Lookup · <b>{key}</b></span>
      <div>{directory.map(item=><div key={item.name} data-hit={match===item}>
        <b>{match===item?'▸ ':''}{item.name}</b><small>{step?item.allow?'Can wait':'Wait denied':'Event'}</small>
      </div>)}</div>
    </div>
    <ExploreOptions title="Trace the lookup" labels={['Match name','Check access']} active={step} choose={change}/>
    <Readout label={!step?match?'Found '+key:'No exact match':!match?'Policy check skipped':match.allow?'SYNCHRONIZE allowed':'SYNCHRONIZE denied'}>
      {!step?match?'The exact spelling is present. Check the requested right next.':'The directory has Ready with an uppercase R. No new object is created.':
        !match?'There is no matching object to check.':match.allow?'The sample process can use the returned handle in a wait.':'The event exists, but this caller cannot obtain that right.'}
    </Readout>
  </>;
}

function Identity({chosen}:Choice){
  const [state,change]=useState(0);
  const {key,object}=handles[chosen];
  const same=object===ready;
  const value=state?ready.on===object.on:same;
  return <>
    <div className="ob-identity">
      <div><b>A</b><b>{key}</b></div>
      <svg aria-hidden="true" viewBox="0 0 200 40" preserveAspectRatio="none">
        <path d={same?'M50 0 C50 24 97 13 97 40 M150 0 C150 24 103 13 103 40':'M50 0 V40 M150 0 V40'}/>
      </svg>
      <div>{(same?[ready]:[ready,object]).map(event=><div key={event.name}>
        <b data-active={!state}>{event.name}</b>
        <span data-active={!!state}>{event.on?'Signaled':'Idle'}</span>
      </div>)}</div>
    </div>
    <ExploreOptions title="Compare the two handles" labels={['Identity','Signal state']} active={state} choose={change}/>
    <Readout label={state?value?'Same signal state':'Different signal states':same?'One object':'Two objects'}>
      {same?'A and B refer to Ready. There is one state for both references.':
        state?'Signal state is a property of each event. It can change while identity remains the same.':
          'A refers to Ready. '+key+' refers to '+object.name+'. The identities differ even if the two events are both signaled.'}
    </Readout>
  </>;
}

function ArrayWait({chosen}:Choice){
  const rows=waitSets[chosen];
  const index=firstReady(rows);
  const [slot,change]=useState(Math.max(0,index));
  const current=rows[slot];
  const beyond=index>=0&&slot>index;
  if(!current)return null;
  return <>
    <div className="ob-array">
      {rows.map((row,i)=><button type="button" key={row.name} aria-pressed={slot===i} onClick={()=>change(i)}
        aria-label={'Inspect slot '+i} data-hit={i===index}>
        <span>{i}</span><b>{row.name}</b><span>{row.on?'Signaled':'Idle'}</span>
        {index===i?<Icon name="check" size={18}/>:<span aria-hidden="true">{i>index&&index>=0?'·':'→'}</span>}
      </button>)}
    </div>
    <Readout label={'Slot '+slot+' · '+(beyond?'after first match':index===slot?'selected':'idle')}>
      {index===slot?'The first signal is at index '+slot+'. The other events stay in their current states.':
        beyond?current.on?'This event is also ready. The earlier signaled entry takes priority.':'An earlier signal already satisfies the wait.':
          index<0?'Every event is idle. A zero timeout gives WAIT_TIMEOUT.':'This event does not satisfy the condition. Continue in array order.'}
    </Readout>
  </>;
}

function Close({chosen}:Choice){
  const [after,change]=useState(1);
  const row=owners[chosen];
  const {handles,refs,name,life}=counts(row,!!after);
  return <>
    <div className="ob-key ob-close">
      <span>{row.open.map((key,i)=>i===0&&after?<s key={key}>{key}</s>:<b key={key}>{key}</b>)}</span>
      <Icon name="next" size={18}/>
      <b>Name {name}</b>
    </div>
    <div className="ob-refs">
      <div><span>Open handles</span><b>{handles}</b></div>
      <div><span>Internal references</span><b>+ {row.extra}</b></div>
      <div><span>Total references</span><b>{refs}</b></div>
    </div>
    <ExploreOptions title={'Close handle '+row.open[0]} labels={['Before','After']} active={after} choose={change}/>
    <Readout label={'Name '+name+' · object '+life}>
      {!after?'The selected handle is still valid. The temporary event has a name.':
        handles?'B remains open, so a handle and a reference still exist.':
          refs?'One internal reference keeps the object alive even after the name disappears.':
            'The last handle and the last reference are gone in this example.'}
    </Readout>
  </>;
}

export function ObjectEventFigure({picture}:{picture:Picture}){
  const Scene={create:Create,open:Open,identity:Identity,array:ArrayWait,close:Close}[picture.scene];
  return <div className="objevent-figure"><Probe summary={objeventResult(picture)}>
    <Scene chosen={picture.chosen}/>
  </Probe></div>;
}
