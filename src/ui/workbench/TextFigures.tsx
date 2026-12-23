import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { compareUnit, conversion, inputBytes, localTime, normalizedText, numberExample, textResult, textUnits } from '../../domain/text-model.ts';
import { ExploreOptions, Probe, Readout } from './FigureControls';
import '../styles/text-figures.css';

type Picture=Drawing<'text'>;
type Choice={chosen:Picture['chosen']};

function Tape({items,from=0,to=items.length}:{items:string[]|readonly string[];from?:number;to?:number}){
  return <div className="txt-tape">
    {items.map((item,i)=>({item,i})).map(({item,i})=><b key={i} data-on={i>=from&&i<to}>
      {i>=from&&i<to&&<span className="sr">Included · </span>}{item}
    </b>)}
  </div>;
}
function BufferView({chosen,long}:Choice&{long:boolean}){
  const [second,choose]=useState(0);
  const {data,units,first,bytes}=textUnits(long,chosen);
  const n=second?long?first:units+1:units;
  return <>
    <ExploreOptions title="Which units count?" labels={long?['Length prefix','First null']:['Return value','Storage']} active={second} choose={choose}/>
    <Tape items={[...data,'End']} to={n}/>
    <Readout label={n+' counted · '+(2*n)+' bytes'}>
      {long?(second?'A scan stops at the first zero.':'The prefix records '+bytes+' data bytes, including embedded zeros.'):
        second?'The last zero occupies two more bytes.':'The length excludes the terminating zero.'}
    </Readout>
    <small>End marks a final UTF-16 zero unit. Each box occupies two bytes.</small>
  </>;
}
function Wide({chosen}:Choice){
  const {units,symbols,bytes}=conversion(chosen);
  const [at,set]=useState(0);
  const from=at===0?0:at===1?1:4;
  const to=at===0?1:at===1?4:5;
  return <>
    <ExploreOptions title="Follow a decoded element" labels={symbols} active={at} choose={set}/>
    <span>UTF-8 · {bytes} input {bytes===1?'byte':'bytes'}</span>
    <Tape items={inputBytes.slice(0,bytes)} from={from} to={to}/>
    <span>UTF-16 · expected output</span>
    <Tape items={units} from={at} to={at+1}/>
    <Readout label={symbols[at]+' → '+units[at]}>
      {to-from} input {to-from===1?'byte':'bytes'} → 1 UTF-16 unit · 2 bytes
    </Readout>
    <small>The sizing query counts space. The output row illustrates a later conversion.</small>
  </>;
}
function Forms({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const {codes,value}=normalizedText(at===1);
  return <>
    <ExploreOptions title="Compare the same input" labels={['Form C','Form D']} active={at} choose={set}/>
    <div className="txt-accent"><span>{value}</span>
      <div><Tape items={codes}/></div>
    </div>
    <Readout label={codes.length+(at?' code points':' code point')}>
      {at?'An A followed by a combining diaeresis.':'A single precomposed character.'}
    </Readout>
    <small>The code requests form {chosen?'D':'C'}. A similar appearance can hide a different sequence.</small>
  </>;
}
function Ordinal({chosen}:Choice){
  const [compose,set]=useState(0);
  const {unit,reference,order,symbol,text}=compareUnit(chosen,!!compose);
  const codes=text.split('').map(char=>char.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'));
  return <>
    <ExploreOptions title="Compare the candidate against Ä" labels={['Original','Compose first']} active={compose} choose={set}/>
    <div className="txt-compare">
      <Tape items={codes} to={1}/><b>{symbol}</b><Tape items={['00C4']}/>
    </div>
    <Readout label={'First units · '+unit+' '+symbol+' '+reference}>
      Result {order} · {order===1?'Less':order===2?'Equal':'Greater'}
    </Readout>
    <small>The example compares the original string. Composition is an optional separate operation.</small>
  </>;
}
function NumberView({chosen}:Choice){
  const [view,set]=useState(0);
  const {preview,group,decimal,capacity}=numberExample(chosen);
  return <>
    <ExploreOptions title="Study the sizing query" labels={['Display','Buffer']} active={view} choose={set}/>
    <Tape items={[...preview,'NUL']} to={view?capacity:capacity-1}/>
    <Readout label={view?capacity+' required':(capacity-1)+' visible'}>
      Grouping {group||'off'} · Decimal separator {decimal}
    </Readout>
    <small>The display preview shows how a later formatting pass could fill the buffer.</small>
  </>;
}

function Zone({chosen}:Choice){
  const [minutes,set]=useState(30);
  const local=localTime(chosen,minutes);
  const utc=localTime(1,minutes);
  return <>
    <label>UTC on 1 Jan 2025 · {utc.time}
      <input type="range" min="0" max="360" step="30" value={minutes} onChange={event=>set(event.currentTarget.valueAsNumber)}/>
    </label>
    <div className="txt-days" aria-hidden="true">
      <span>31 Dec</span><span>1 Jan</span>
      <b style={{left:(50+local.local/14.4)+'%'}}/>
    </div>
    <Readout label={local.day+' · '+local.time}>
      {minutes} − ({local.bias}) = {local.local} minutes from midnight
    </Readout>
    <small>Drag to compare nearby times using the same fixed bias. The code starts at 00:30 UTC.</small>
  </>;
}

export function TextFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  return <Probe summary={textResult(picture)??''}>
    {scene==='wide'?<Wide chosen={chosen}/>:scene==='form'?<Forms chosen={chosen}/>:
      scene==='ordinal'?<Ordinal chosen={chosen}/>:scene==='number'?<NumberView chosen={chosen}/>:
      scene==='local'?<Zone chosen={chosen}/>:<BufferView chosen={chosen} long={scene==='bstr'}/>}
  </Probe>;
}
