import {useState} from 'react';
import type {Drawing} from '../../domain/illustration.ts';
import {codes,intervals,masks,winmsgResult,peekAt,posted,queueBits,receiverFor,recipients,returnPaths,returns,targets} from '../../domain/winmsg-model.ts';
import {ExploreOptions,Probe,Rail,Readout} from './FigureControls';
import '../styles/winmsg-figures.css';

type Picture=Drawing<'message'>;
type Choice={chosen:Picture['chosen']};
const flags=(value:number)=>[value&1?'Key':'',value&2?'Move':''].filter(Boolean).join(' + ')||'None';

function Status({chosen}:Choice){
  const [interval,select]=useState(0);
  const {current,fresh,packed}=queueBits(chosen,interval);
  return <>
    <ExploreOptions title="Check again without removing work" labels={intervals} active={interval} choose={select}/>
    <div className="figure-pair">
      <div data-active={current>0}>High · {current}<b>{flags(current)}</b></div>
      <div data-active={fresh>0}>Low · {fresh}<b>{flags(fresh)}</b></div>
    </div>
    <Readout label={'Mask '+masks[chosen]+' → 0x'+packed.toString(16).padStart(8,'0')}>
      {interval===0?'One old key and one new movement are pending. Only requested types appear.':
      interval===1?'Nothing new arrived. An observation leaves the input pending.':
        'After the repeat check, another key arrives. Two waiting keys still take one category bit.'}
    </Readout>
  </>;
}

function Peek({chosen}:Choice){
  const [filter,select]=useState<number>(chosen);
  const [remove,toggle]=useState(0);
  const {match,remaining}=peekAt(filter,remove===0);
  return <>
    <ExploreOptions title="Replay the same queue for" labels={targets} active={filter} choose={select}/>
    <ExploreOptions title="After a match" labels={['Remove','Keep']} active={remove} choose={toggle}/>
    <div className="wm-envelope">
      {posted.map(item=><div key={item} data-received={match===item}>
        <b>{item}</b><span>{match===item?'Copied':'Skipped'}</span>
        <span>{remaining.includes(item)?'Queued':'Removed'}</span>
      </div>)}
    </div>
    <Readout label={(match??'No copy')+' · '+remaining.length+' left'}>
      {!match?'The filter found no eligible update. No valid MSG is available from this check.':
        remove?'PM_NOREMOVE lets the viewer see the update without consuming it.':
          'PM_REMOVE consumes the matched update. A nonmatching message can remain at the front.'}
    </Readout>
  </>;
}

function Branch({chosen}:Choice){
  const [record,change]=useState<number>(chosen);
  const code=returns[record]??1;
  return <>
    <ExploreOptions title="Trace one returned value" labels={['Update · 1','Quit · 0','Error · −1']} active={record} choose={change}/>
    <div className="wm-compare">
      <div><code>result != 0</code><span data-alert={code===-1}>{code===0?'Exit':code===1?'Process':'Wrong · process'}</span></div>
      <div><code>result == -1</code><span>{code===-1?'Handle error':'Continue check'}</span></div>
      <div><code>result == 0</code><span>{code===-1?'Skipped':code===0?'Exit':'Dispatch'}</span></div>
    </div>
    <Readout label={'Signed check · '+returnPaths[record]}>
      {code===-1?'The short test would try to process an invalid record. Stop at the error check.':
        code===0?'The loop reads 7 from wParam. No window procedure receives WM_QUIT.':
          'A valid Preview update reaches normal dispatch. Its return value passed both checks.'}
    </Readout>
  </>;
}

function Receiver({chosen}:Choice){
  const [index,choose]=useState<number>(chosen);
  const [stage,move]=useState(0);
  const timer=index===2;
  const call=receiverFor(index);
  return <>
    <ExploreOptions title="Record to follow" labels={recipients} active={index} choose={i=>{choose(i);move(0);}}/>
    <Rail items={['MSG','Dispatch',call]} active={stage}/>
    <div className="wm-envelope">
      <div data-received={!timer}><b>hwnd</b><span>{timer?'Preview':recipients[index]}</span></div>
      <div><b>message</b><span>{timer?'WM_TIMER':'WM_APP + 1'}</span></div>
      <div data-received={timer}><b>lParam</b><span>{timer?'TimerProc':'0'}</span></div>
    </div>
    <button type="button" className="wm-advance" onClick={()=>move((stage+1)%3)}>
      {stage===2?'Replay delivery':'Next delivery step'}</button>
    <Readout label={['Read MSG','Select handler',recipients[index]+' · '+call][stage]}>
      {stage===0?'An eligible record has already reached the loop. Inspect its message and target.':
        timer?'WM_TIMER with a registered callback routes this tick to the viewer’s clock routine.':
        'The update has the same number for both windows. The handle identifies the recipient.'}
    </Readout>
  </>;
}

function Quit({chosen}:Choice){
  const [step,select]=useState(0);
  const code=codes[chosen];
  const steps=[
    ['WM_CLOSE','The viewer receives a close request. Our user decides to accept it.'],
    ['WM_DESTROY','The viewer calls DestroyWindow and handles the destruction notification for its main window.'],
    ['PostQuitMessage('+code+')','Request a quit indication with code '+code+'. This void function returns right away.'],
    ['WM_NCDESTROY','The procedure can finish releasing per-window data while the quit request is pending.'],
    ['GetMessageW → 0','The loop has retrieved WM_QUIT. Its wParam holds '+code+'. Nothing is dispatched.'],
    ['Return '+code,'The loop returns the requested value. The retrieval result remains zero.'],
  ] as const;
  const current=steps[step]??steps[0];
  return <>
    <Rail items={['Close','Destroy','Post','Finish','Get','Exit']} active={step}/>
    <label>Shutdown step · {step+1} of 6
      <input type="range" min="1" max={steps.length} value={step+1} onChange={event=>select(Number(event.currentTarget.value)-1)}/>
    </label>
    <div className="figure-pair">
      <div data-active={step>=2}>Quit code<b>{step>=2?code:'Pending'}</b></div>
      <div data-active={step>=4}>GetMessageW<b>{step>=4?0:'Not yet called'}</b></div>
    </div>
    <Readout label={current[0]}>{current[1]}</Readout>
  </>;
}

export function WinMsgFigure({picture}:{picture:Picture}){
  const Component={flags:Status,peek:Peek,branch:Branch,dispatch:Receiver,quit:Quit}[picture.scene];
  return <div className="message-figure"><Probe summary={winmsgResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
