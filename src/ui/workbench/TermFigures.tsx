import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { termResult, argumentsByLine, lines, associations, roles, batch, queue, characters, cellRun } from '../../domain/term-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/term-figures.css';

type Picture=Drawing<'term'>;
type Chosen={chosen:0|1|2};
function ArgumentsView({chosen}:Chosen){
  const [at,select]=useState(0);
  const args=argumentsByLine[chosen];
  return <>
    <div className="term-line">{lines[chosen]}</div>
    <ExploreOptions title="Inspect an argument" labels={args.map((_,i)=>'argv['+i+']')} active={at} choose={select}/>
    <Readout label={'argv['+at+'] = '+args[at]}>
      {at===0?'The program name counts as the first argument.':
        chosen===1?'The quoted space stays inside the second string.':'White space separates the two color words here.'}
    </Readout>
    <div className="term-block"><span>One allocation · LocalFree once</span>
      {args.map((text,i)=><b key={text} data-on={at===i}>{text}<small> NUL</small></b>)}
    </div>
  </>;
}
function Streams({chosen}:Chosen){
  const [redirect,select]=useState(true);
  const targets=[associations[0],redirect?associations[1]:associations[2],associations[2]];
  return <>
    <ExploreOptions title="Compare a process configuration" labels={['Redirected output','Shared screen']} active={redirect?0:1} choose={v=>select(!v)}/>
    <div className="figure-facts">{roles.map((name,i)=>
      <div key={name} data-active={chosen===i}><span>{name} →</span><b>{targets[i]}</b></div>)}
    </div>
    <Readout label={roles[chosen]+' · '+targets[chosen]}>
      {redirect?'Only standard output is redirected in the example.':'In this comparison, both output roles point at the screen. Standard input is unchanged.'}
    </Readout>
  </>;
}
function Input({chosen,peek=false}:Chosen&{peek?:boolean}){
  const [at,select]=useState(0);
  const capacity=([1,2,6] as const)[chosen];
  const {returned,remaining}=batch(capacity,peek);
  return <>
    <div className="term-queue">
      <small>Original queue · select a record</small>
      <ExploreOptions title="Input records in order" labels={queue} active={at} choose={select}/>
      <small>Caller’s array · {returned.length} of {capacity} slots filled</small>
      <div>{returned.map(name=><b key={name} data-on={queue[at]===name}>{name}</b>)}
        {capacity>4&&<span>2 unused</span>}
      </div>
      <small>Still queued · {remaining.length}</small>
      <div>{remaining.map(name=><b key={name} data-on={queue[at]===name}>{name}</b>)}
        {!remaining.length&&<span>Empty · next consuming read would wait</span>}
      </div>
    </div>
    <Readout label={['Key down · repeat 3','Key up · release','Window size record','Mouse record'][at]}>
      {at<returned.length?(peek?'Copied and still queued.':'Returned to the caller and removed from the queue.'):
        'Outside the copied prefix. This record remains in the queue.'}
      {at===0?' Three repeats are described by this single record.':''}
    </Readout>
  </>;
}
export function ConsoleCells({count}:{count:number}){
  const {copied,short,lastIndex}=cellRun(count);
  const [at,change]=useState(lastIndex);
  const valid=at>=6&&at<=lastIndex;
  return <Probe summary={copied+' · '+copied.length+' copied'}>
    <div className="term-grid" aria-hidden="true">{characters.split('').map((name,index)=>
      <b key={name} data-on={index>=6&&index<=lastIndex} data-probe={index===at}>{name}</b>)}
    </div>
    <label>Inspect cell · column {at%8}, row {Math.floor(at/8)}
      <input type="range" aria-label="Inspect cell" min={0} max={23} value={at} onChange={e=>change(e.target.valueAsNumber)}/>
    </label>
    <ExploreOptions title="Jump to a cell" labels={['First copied','Last copied','Buffer end']}
      active={at===6?0:at===lastIndex?1:at===23?2:-1} choose={i=>change(i===0?6:i===1?lastIndex:23)}/>
    <Readout label={characters[at]+' · '+(valid?'copy position '+(at-5):at<6?'before the start':'beyond the request')}>
      {short?'The request extends past X. '+(count-copied.length)+' positions cannot be filled.':
        'Start at G. The copied sequence ends at '+characters[lastIndex]+'.'}
    </Readout>
  </Probe>;
}

export function TermFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    switch(scene){
      case 'arguments':return <ArgumentsView chosen={chosen}/>;
      case 'streams':return <Streams chosen={chosen}/>;
      case 'peek':return <Input peek chosen={chosen}/>;
      case 'read':return <Input chosen={chosen}/>;
    }
  }
  return <Probe summary={termResult(picture)??''}>{panel()}</Probe>;
}
