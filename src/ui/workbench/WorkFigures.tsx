import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { callbackQueue, dpcEvent, exits, flags, levels, ownership, priority, requests, slots, workResult } from '../../domain/work-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import { Icon } from './Icon';
import '../styles/work-figures.css';

type Picture=Drawing<'work'>;
type Choice={chosen:Picture['chosen']};

function Priority({chosen}:Choice){
  const [ready,set]=useState(true);
  const worker=priority[chosen];
  return <>
    <Rail items={['7 · Below','8 · Normal','9 · Above']} active={worker.relative+1}/>
    <ExploreOptions title="Worker state · normal priority class" labels={['Ready','Waiting']} active={ready?0:1} choose={index=>set(!index)}/>
    <Readout label={'Base '+(8+worker.relative)+' · '+worker.label}>
      {ready?'Eligible for scheduling. Base priority alone does not decide who runs next.':
        'The thread is waiting. Its base priority does not satisfy a wait.'}
    </Readout>
  </>;
}
function Exit({chosen}:Choice){
  const [at,select]=useState<number>(chosen);
  const sample=exits[at];
  return <>
    <ExploreOptions title="Compare program outcomes" labels={['Running','Completed','Declined']} active={at} choose={select}/>
    <div className="figure-pair">
      <div><small>Query</small><b>Success</b></div>
      <div data-active={at!==0}><small>Child · {sample?.state}</small><b>{sample?.code}</b></div>
    </div>
    <Readout label={sample?.meaning}>{at?'Final code defined by the sample program.':'Wait for the child to finish before reading a final code.'}</Readout>
  </>;
}

function Handles({chosen}:Choice){
  const [at,select]=useState<number>(chosen);
  const row=flags[at];
  return <>
    <ExploreOptions title="Inspect one of three handles" labels={['Handle 0','Handle 1','Handle 2']} active={at} choose={select}/>
    <svg preserveAspectRatio="none" className="work-wire" viewBox="0 0 300 44" aria-hidden="true">
      {flags.map((flag,i)=><path d={'M'+(50+100*i)+' 0 V8 C'+(50+100*i)+' 24 '+(flag.target==='A'?75:225)+' 16 '+(flag.target==='A'?75:225)+' 44'}
        key={flag.bits} data-current={i===at}/>)}
    </svg>
    <div className="figure-pair">
      {['A','B'].map(name=><div key={name} data-active={row?.target===name}><b>Event {name}</b></div>)}
    </div>
    <Readout label={'Handle '+at+' → event '+row?.target}>{row?.label}</Readout>
    <small>Handles 0 and 1 refer to the same object. The flags belong to individual handles.</small>
  </>;
}

function Lock({chosen,section}:Choice&{section:boolean}){
  const {before,after,allowed}=ownership(section?'section':'mutex',chosen);
  const [at,set]=useState(1);
  const lock=at?after:before;
  return <>
    <ExploreOptions title={section?'A tries to enter':'A tries to release'} labels={['Before','After']} active={at} choose={set}/>
    <div className="figure-pair work-lock">
      {['A','B'].map(worker=><div key={worker} data-active={worker===lock.owner}>
        <b>Thread {worker}</b>
        <div aria-hidden="true">
          {[1,2].map(level=><i key={level} data-held={worker===lock.owner&&lock.depth>=level}/>)}
        </div>
      </div>)}
    </div>
    <Readout label={(lock.depth?'Owner '+lock.owner:'Free')+' · depth '+lock.depth}>
      {!at?'Initial ownership in this scenario.':allowed?
        section?'One successful entry adds one matching leave.':'One release reduces the acquisition count by one.':
        section?'B already owns it. A skips the protected work.':'A is not the owner. B keeps its acquisition.'}
    </Readout>
  </>;
}

function Slots({chosen}:Choice){
  const [at,set]=useState(0);
  const slot=slots[chosen];
  return <>
    <ExploreOptions title={'One index · '+slot.name} labels={['Thread A','Thread B']} active={at} choose={set}/>
    <div className="work-slots">
      {slots.map((entry,i)=><div key={entry.name}>
        <b>{entry.name}</b>
        <span data-on={!at&&i===chosen}>{entry.a}</span>
        <span data-on={at===1&&i===chosen}>{entry.b}</span>
      </div>)}
    </div>
    <Readout label={'Thread '+(at?'B · '+slot.b:'A · '+slot.a)}>{!at&&chosen===1?
      'The value is zero. The immediate error check reports success.':at?'Comparison only. The code reads the same index on A.':
      'This is the value read by the code on A.'}</Readout>
  </>;
}

function Wait({chosen}:Choice){
  const [at,set]=useState(1);
  const {now,next,queued}=callbackQueue(!chosen,at===2);
  return <>
    <ExploreOptions title="Follow one pending callback" labels={['Before','After wait','Later alertable wait']} active={at} choose={set}/>
    <div className="figure-pair work-callback">
      <div data-active={!at||!!queued}><span>Pending</span><b>{at?queued:1}</b></div>
      <div data-active={!!at&&!queued}><span>Delivered</span><b>{at?now+next:0}</b></div>
    </div>
    <Readout label={chosen?'First wait · ordinary':'First wait · alertable'}>
      {!at?'One completion is waiting on the issuing thread.':next?'The same thread can deliver the pending callback now.':
        queued?'The first interval expires with the callback queued.':'The callback was delivered in the first wait.'}
    </Readout>
  </>;
}

function Queue({chosen}:Choice){
  const [at,set]=useState(1);
  const {name,queued,added}=dpcEvent(chosen,!!at);
  return <>
    <ExploreOptions title={'Queue object '+name} labels={['Before insert','After insert']} active={at} choose={set}/>
    <div className="work-dpc">
      <span data-held={queued}>{queued?name:'Empty'}</span>
      <span>Empty</span>
    </div>
    <Readout label={(queued?1:0)+' pending'}>{!at?(chosen===1?'An entry is already pending.':chosen===2?'The previous callback has finished.':'The queue starts empty.'):
      added?'One entry added for '+name+'.':'No duplicate was inserted. The previous entry stays queued.'}</Readout>
  </>;
}

function Level({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const entry=levels[at];
  return <>
    <div className="work-levels">
      {levels.map((item,i)=><button key={item.name} type="button" aria-pressed={at===i} onClick={()=>set(i)}>
        <span>{item.name}</span><b>{item.level}</b>
      </button>)}
    </div>
    <Readout label={entry?.wait}>{entry?.description}</Readout>
    <small>Compare recordings. Choosing a sample cannot change the execution level.</small>
  </>;
}
function Direction({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const item=requests[at];
  return <>
    <ExploreOptions title="Inspect each packet" labels={['A · Read','B · Write','C · Close']} active={at} choose={set}/>
    <div className="work-transfer">
      <b>Caller</b>
      <span key={at} data-flow={at}><Icon name={at===2?'close':at?'next':'back'}/></span>
      <b>Device</b>
    </div>
    <Readout label={item?.operation}>Requested direction · {item?.direction}</Readout>
  </>;
}

export function WorkFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'mutex':case 'section':return <Lock chosen={chosen} section={scene==='section'}/>;
      case 'priority':return <Priority chosen={chosen}/>;
      case 'exit':return <Exit chosen={chosen}/>;
      case 'handle':return <Handles chosen={chosen}/>;
      case 'slots':return <Slots chosen={chosen}/>;
      case 'wait':return <Wait chosen={chosen}/>;
      case 'queue':return <Queue chosen={chosen}/>;
      case 'level':return <Level chosen={chosen}/>;
      case 'direction':return <Direction chosen={chosen}/>;
    }
  }
  return <Probe summary={workResult(picture)??''}>{panel()}</Probe>;
}
