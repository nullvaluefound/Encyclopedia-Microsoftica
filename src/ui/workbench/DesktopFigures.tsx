import { useState } from 'react';
import type { Drawing } from '../../domain/illustration.ts';
import { desktopResult, effects, featureLevels, feedback, filters, folderPaths, formats, graphicsTier, keys, messageQueue, messages, modes, outputFlag, restrictions, styles, thresholds } from '../../domain/desktop-model.ts';
import { ExploreOptions, Probe, Rail, Readout } from './FigureControls';
import { Icon } from './Icon';
import '../styles/desktop-figures.css';

type Picture=Drawing<'desktop'>;
type Choice={chosen:0|1|2};
const indices=[0,1,2] as const;

function Queue({chosen}:Choice){
  const [at,move]=useState(1);
  const {queued,copied,dispatched}=messageQueue(!!chosen,at);
  return <>
    <ExploreOptions title="Follow message A" labels={['Posted','Peek','Dispatch copy']} active={at} choose={move}/>
    <div className="desk-queue">
      {['Queue','Copy','Procedure'].map((label,i)=>
        <div key={label}><small>{label}</small><b data-on={[queued,copied,dispatched][i]}>
          {[queued,copied,dispatched][i]?'A':'–'}
        </b></div>)}
    </div>
    <Readout label={(queued?'1 queued':'Queue empty')+(copied?' · 1 copied':'')}>
      {dispatched?'Separate dispatch delivers the copy.':copied?'The procedure has yet to run.':'The application has posted one ordinary message.'}
    </Readout>
  </>;
}
function ConsoleBits({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const {mask,value}=outputFlag(indices[at]??chosen);
  return <>
    <ExploreOptions title="Test a mask against output mode 3" labels={['Bit 0','Bit 1','Bit 2']} active={at} choose={set}/>
    <div className="desk-bits">
      {Object.entries({Mode:3,Mask:mask,AND:value}).map(([name,n])=><div key={name}>
        <span>{name}</span>
        {[2,1,0].map(bit=><b key={bit} data-on={bit===at}>{(n>>bit)&1}</b>)}
      </div>)}
    </div>
    <Readout label={modes[at]}>3 AND {mask} = {value} · {value?'Set':'Clear'}</Readout>
  </>;
}
function KnownFolder({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const path=folderPaths[at]??'';
  return <>
    <ExploreOptions title="Resolve a known folder ID" labels={['Documents','Pictures']} active={at} choose={set}/>
    <div className="desk-path">
      {path.split('\\').map((part,i)=><span key={part}><Icon name={i?'folder':'drive'} size={15}/>{part}</span>)}
    </div>
    <Readout label={path}>
      {at?'The Pictures ID resolves to a different drive in this profile.':'Documents is under the prepared learner profile.'}
    </Readout>
    <small>Only the ID is requested. The lookup supplies the full location.</small>
  </>;
}
function Key({chosen}:Choice){
  const [at,move]=useState(1);
  return <>
    <ExploreOptions title="Inspect the input queue" labels={['Key retrieved','Translated']} active={at} choose={move}/>
    <div className="desk-key">
      <kbd>{keys[chosen]}</kbd><Icon name="next" size={17}/>
      <b>{at&&chosen!==1?'WM_CHAR':'Empty'}</b>
    </div>
    <Readout label={at?messages[chosen]:'Key event · no queued text yet'}>
      {at?'Translation returns nonzero for every example key.':'The key has been retrieved. Translation is a later step.'}
    </Readout>
  </>;
}
function Tier({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const {level,threshold,available}=graphicsTier(chosen,indices[at]??chosen);
  return <>
    <ExploreOptions title={'Test the sample paths · device '+featureLevels[chosen]} labels={['Basic','Detail','Rich']} active={at} choose={set}/>
    <div className="desk-tier">
      {thresholds.map((name,i)=><div data-current={at===i} data-met={i<=chosen} key={name}>
        <b>{name}</b><Icon name={i<=chosen?'check':'close'} size={16}/>
      </div>)}
    </div>
    <Readout label={level+(available?' meets ':' falls below ')+threshold}>
      The app selects {styles[chosen]} rendering. Feature levels alone cannot predict rendering speed.
    </Readout>
  </>;
}
function Filters({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Choose a one-based filter index" labels={['1','2','3']} active={at} choose={set}/>
    <Rail items={['0 · Text','1 · Images','2 · All']} active={at}/>
    <Readout label={filters[at]}>{at+1} − 1 = array position {at}</Readout>
  </>;
}

function Formats({chosen}:Choice){
  const [at,set]=useState<number>(chosen);
  const item=formats[at];
  return <>
    <ExploreOptions title="Compare paste representations" labels={formats.map(row=>row.label)} active={at} choose={set}/>
    <div className="desk-key">
      <b>Unicode</b><Icon name={at===2?'close':'next'}/><b>{item?.name}</b>
    </div>
    <Readout label={item?.availability}>{at===2?'No file list is available.':'The client can offer a text paste.'}</Readout>
    <small>Format availability is checked against a simulated clipboard. No data is transferred.</small>
  </>;
}

function Drag({chosen}:Choice){
  const [copyOnly,set]=useState(0);
  const effect=feedback(chosen,!copyOnly);
  return <>
    <ExploreOptions title="Source permits" labels={['Copy and move','Only copy']} active={copyOnly} choose={set}/>
    <div className="desk-tier">
      {effects.map((name,i)=><div key={name} data-current={chosen===i} data-met={i===0||i===1&&!copyOnly}>
        <b>{name}</b><Icon name={i===0||i===1&&!copyOnly?'check':'close'} size={16}/>
      </div>)}
    </div>
    <Readout label={'Target prefers '+effects[chosen]+' · '+effect}>
      {effect==='NONE'?'The requested effect is outside the allowed set.':'The cursor can offer this effect. No drop has occurred.'}
    </Readout>
    <small>The code allows copy and move. The second mask is a comparison.</small>
  </>;
}

function Toast({chosen}:{chosen:Picture['chosen']}){
  const [at,set]=useState<number>(chosen);
  return <>
    <ExploreOptions title="Compare example profiles" labels={['None','App','App + user','All three']} active={at} choose={set}/>
    <div className="figure-facts">
      {['Application','User','Group Policy'].map((name,i)=><div key={name} data-active={at===i+1}>
        <span>{name}</span><b>{i<at?'Blocked':'Clear'}</b>
      </div>)}
    </div>
    <Readout label={restrictions[at]}>{at?'The query reports one reason even when several apply.':'This is a setting check. No notification has been sent.'}</Readout>
  </>;
}

export function DesktopFigure({picture}:{picture:Picture}){
  const {scene,chosen}=picture;
  function panel(){
    if(scene==='notification')return <Toast chosen={chosen}/>;
    if(chosen===3)return null;
    switch(scene){
      case 'filters':return <Filters chosen={chosen}/>;
      case 'clip':return <Formats chosen={chosen}/>;
      case 'effect':return <Drag chosen={chosen}/>;
      case 'key':return <Key chosen={chosen}/>;
      case 'folder':return <KnownFolder chosen={chosen}/>;
      case 'mask':return <ConsoleBits chosen={chosen}/>;
      case 'feature':return <Tier chosen={chosen}/>;
      case 'queue':return <Queue chosen={chosen}/>;
    }
  }
  return <Probe summary={desktopResult(picture)??''}>{panel()}</Probe>;
}
