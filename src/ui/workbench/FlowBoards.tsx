import type {ReactNode} from 'react';
import {folderItems,regionLabels,reportLabels,responseBytes,resultTypes,viewTitles,type Flow} from '../../domain/simulation/flows.ts';
import {jobDetails, jobLabel, type JobState} from '../../domain/simulation/jobs.ts';
import {processRequests} from '../../domain/launch-model.ts';
import {Icon} from './Icon';
import {resourceLabel} from '../../domain/simulation/resources.ts';
import {ResourceBoard} from './ResourceBoard';
import '../styles/flow-boards.css';

export function flowLabel(s:Flow){
  switch(s.id){
    case 'sharedRead':case 'reservation':case 'settingRead':case 'streamEnd':return resourceLabel(s);
    case 'childRun':case 'workerRun':return jobLabel(s);
    case 'folder':return s.phase+' · '+s.names.length+' copied';
    case 'response':return s.phase+' · '+s.received.length+' of 8 bytes';
    case 'board':return s.open?(s.borrowed?'Borrowed · '+s.locks+' locks':'Open'):(s.copied?'Closed · copy kept':'Closed');
    case 'moduleData':return s.slot<0?'No selection':s.slot===2?'Missing':(s.slot?'Swatches':'Palette')+
      ' · '+(s.pointer?'Pointer':s.loaded?'Loaded':s.size?s.size+' bytes':'Found');
    case 'viewLife':return s.phase==='Live'?viewTitles[s.title]+' · '+(s.visible?'Visible':'Hidden')+
      (s.measured||s.read?' · '+s.width+' × '+s.height:''):s.phase;
    case 'quit':return s.exited?'Exit '+s.code:s.code<0?'Queue empty':'Quit '+s.code+' pending';
    case 'clock':return s.now+' ms · '+(s.due>=0?'due '+s.due:'inactive');
    case 'power':return s.closed?'Released':s.system+' system · '+s.display+' display';
    case 'reports':return s.phase<0?'Starting':reportLabels[s.phase];
    case 'settings':return s.closed?'Closed':s.item===2?'No more values':s.item<0?s.measured?'Limits read':'Open key':'Index '+s.item+' · '+s.capacity+' B';
    case 'recordsHeld':return s.phase==='Closed'?'Query closed':(3-s.index)+' left · '+s.slots.join('').length+' open';
    case 'shapes':return s.mode<0?'No result':regionLabels[s.mode]+(s.point<0?s.box?' · bounds':'':s.inside?' · inside':' · outside');
    case 'coordinates':return s.local?'Client (45, 25)':'Screen (145, 85)';
    case 'startup':return s.starts?s.starts+' cleanups due':'No active starts';
    case 'properties':return s.key<0?'Slot available':resultTypes[s.key];
    case 'processHandles':return s.phase==='Open'?processRequests[0].handle+' open':s.phase;
    case 'accounting':return s.job<0?s.rows.length+' recorded':s.matches?'Totals match':'Check membership';
    case 'collection':return (s.complete?'Finished':'Open')+' · '+s.items.length+' buffered';
  }
}

type Current<K extends Flow['id']>=Extract<Flow,{id:K}>;
const slots=[0,1,2];
function Cell({title,text,lit=false,children}:{title:string;text:string;lit?:boolean;children?:ReactNode}){
  return <div className="flow-cell" data-lit={lit}>
    <small>{title}</small>{children}<b>{text}</b>
  </div>;
}
function Meter({title,value,limit,max=limit}:{title:string;value:number;limit:number;max?:number}){
  return <div className="flow-meter"><small>{title}</small>
    <div aria-hidden="true">
      <i style={{width:100*value/max+'%'}}/>
      <em style={{left:100*limit/max+'%'}}/>
    </div><b>{value}</b></div>;
}
function Folder({s}:{s:Current<'folder'>}){
  const files=s.pattern===2?[]:s.pattern===1?['Map.png']:folderItems;
  return <>
    <div className="flow-heading"><Icon name="folder" size={19}/>
      {s.pattern<0?'Select a pattern':s.pattern===0?'*.txt':s.pattern===1?'Map.png':'*.wav'}
      <b>{s.phase}</b>
    </div>
    {s.pattern>=0&&files.length>0?<div className="flow-row">
      {files.map((name,i)=><Cell title={s.names[i]?'Copied':'Pending'} key={name} text={name} lit={!!s.names[i]}/>)}
    </div>:<small>{s.pattern===2?'No matches · no handle':'Three text files and an image'}</small>}
  </>;
}
function Response({s}:{s:Current<'response'>}){
  return <>
    <div className="flow-heading">Body · two batches<b>{s.phase}</b></div>
    <div className="flow-bytes" role="img" aria-label={'Received '+(s.received||'nothing')+' of '+responseBytes}>
      {[...responseBytes].map((byte,at)=>({byte,at})).map(({byte,at:i})=><b key={i} data-lit={i<s.received.length}
        data-new={i>=s.received.length-s.count&&i<s.received.length}>{byte}</b>)}
    </div>
    <small>{s.count<0?'No reads yet':s.count===0?'Zero returned · end confirmed':s.count+' new · '+s.received.length+' saved'}</small>
  </>;
}
function Timing({s}:{s:Current<'clock'>}){
  const horizon=Math.max(s.now,s.due,12);
  const passed=s.now/horizon;
  return <div className="flow-clock">
    <svg aria-hidden="true" viewBox="0 0 92 92">
      <circle cx="46" cy="46" r="39" stroke="var(--control)" fill="var(--panel)" strokeWidth="4"/>
      <circle cx="46" cy="46" r="39" fill="none" pathLength="1" strokeDasharray={passed+' 1'}
        stroke="var(--link)" strokeWidth="5" transform="rotate(-90 46 46)"/>
      <g transform={'rotate('+passed*360+' 46 46)'}>
        <path d="M46 46V16" strokeLinecap="round" stroke="var(--complete)" strokeWidth="3"/>
      </g>
      {s.due>=0&&<circle transform={'rotate('+s.due/horizon*360+' 46 46)'} cx="46" cy="7" r="5" fill="var(--warning)"/>}
      <circle cx="46" cy="46" r="4" fill="var(--complete)"/>
    </svg>
    <div><b>Clock · {s.now} ms</b><span>{s.due<0?'No deadline':s.due-s.now+' ms to signal'}</span><small>Dial · 0 to {horizon} ms</small></div>
  </div>;
}

function Shape({s}:{s:Current<'shapes'>}){
  const label=s.mode<0?'Two overlapping rectangles':regionLabels[s.mode]+' region'+(s.box?' with bounding box':'')+
    (s.point<0?'':' · ('+(2+s.point*4)+', 3) '+(s.inside?'inside':'outside'));
  return <svg viewBox="0 0 256 125" className="flow-shape" role="img" aria-label={label}>
    <g transform="translate(51 12) scale(12)">
      <g fill="var(--complete)" fillOpacity=".38">
        {s.mode===0&&<path d="M0 0H8V2H12V8H4V6H0Z"/>}
        {s.mode===1&&<rect x="4" y="2" width="4" height="4"/>}
        {s.mode===2&&<path d="M0 0H8V6H0ZM4 2H12V8H4Z" fillRule="evenodd"/>}
      </g>
      <g fill="none" strokeWidth=".12">
        <rect x="0" y="0" width="8" height="6" stroke="var(--link)"/>
        <rect x="4" y="2" width="8" height="6" stroke="var(--complete)"/>
        {s.box&&<rect x={s.mode===1?4:0} y={s.mode===1?2:0} width={s.mode===1?4:12} height={s.mode===1?4:8}
          strokeDasharray=".35 .2" stroke="var(--warning)" strokeWidth=".22"/>}
      </g>
      {s.point>=0&&<g transform={'translate('+(2+s.point*4)+' 3)'}>
        <circle r=".62" stroke="var(--canvas)" strokeWidth=".22" fill={s.inside?'var(--complete)':'var(--warning)'}/>
        <path d={s.inside?'M-.3 0L-.07 .22L.29 -.25':'M-.27 -.27L.27 .27M.27 -.27L-.27 .27'} fill="none" stroke="var(--canvas)" strokeWidth=".16"/>
      </g>}
    </g>
    <text x="31" y="25" fill="var(--link)">A</text>
    <text x="204" y="105" fill="var(--complete)">B</text>
  </svg>;
}

function Tiles({s}:{s:Current<'coordinates'>}){
  return <svg className="flow-shape" viewBox="0 0 270 120" role="img"
    aria-label={'Point on shared edge · '+flowLabel(s)+(s.tile===0?' · outside first':s.tile===1?' · inside second':'')}>
    <rect x="10" y="4" width="250" height="112" fill="var(--panel)" stroke="var(--control)" rx="5"/>
    <text x="28" y="22" fill="var(--ink2)">Origin (100, 60)</text>
    <g transform="translate(30 31)">
      <rect width="79" height="70" stroke={s.tile===0?'var(--warning)':'var(--control)'} strokeWidth="2" fill="var(--bench)"/>
      <rect x="79" width="131" height="70" stroke={s.tile===1?'var(--complete)':'var(--control)'} strokeWidth="2"
        fill={s.tile===1?'var(--selected)':'var(--bench)'}/>
      <path d="M79 0V70" stroke="var(--link)" strokeWidth="2" strokeDasharray="4 3"/>
      <text x="30" y="45" fill="var(--ink2)">0</text>
      <text x="141" y="45" fill="var(--ink2)">1</text>
      <path d="M79 22L100 33L91 36L88 46Z" fill="var(--link)" stroke="var(--canvas)" strokeWidth="2"/>
    </g>
  </svg>;
}

function DesktopSample({s}:{s:Current<'viewLife'>}){
  const live=s.phase==='Live';
  const registered=s.phase!=='New'&&s.phase!=='Released';
  // A fixed scale keeps smaller client areas smaller when comparing two runs.
  const scale=0.225;
  const w=Math.round(s.width*scale),h=Math.round(s.height*scale);
  const x=(280-w)/2,y=29+(108-h)/2;
  const label=s.phase==='New'?'Register a class':s.phase==='Registered'?'Ready to create':
    s.phase==='Released'?'Class released':'Instance destroyed';
  const visibility=live?(s.visible?'Visible':'Hidden'):'No instance';
  return <>
    <div className="sample-window" data-live={live} data-visible={s.visible}>
      <svg viewBox="0 0 280 147" aria-hidden="true" fill="none">
        <path d="M14 5h-9v9M266 5h9v9M14 142h-9v-9M266 142h9v-9" stroke="var(--control)"/>
        {live?<g>
          <rect x={x-4} y={y-22} width={w+8} height={h+26} rx={5} stroke="currentColor"
            strokeWidth="1.5" strokeDasharray={s.visible?'none':'4 3'} fill="var(--bench)"/>
          <path d={'M'+x+' '+(y-18)+'h8v8h-8zM'+(x+w-7)+' '+(y-18)+'l7 7m-7 0l7 -7'} stroke="currentColor" strokeWidth="1.5"/>
          {w>110&&<text x={140} y={y-6} textAnchor="middle" fontSize="13" fill="currentColor" fontWeight={600}>{viewTitles[s.title]}</text>}
          <rect x={x} y={y} width={w} height={h} fill="var(--selected)" fillOpacity={s.visible?1:0.2} stroke="currentColor"/>
          {s.visible&&<g>
            <path d={'M'+(x+6)+' '+(y+8)+'h'+(w*.52)+'m-'+(w*.52)+' 7h'+(w*.68)} stroke="var(--link)" strokeWidth="3" strokeLinecap="round"/>
            {h>46&&<path d={'M'+(x+6)+' '+(y+29)+'h'+(w*.42)+'m-'+(w*.42)+' 8h'+(w*.58)} stroke="var(--ink2)" strokeWidth="2" strokeLinecap="round"/>}
          </g>}
          {s.read&&<g className="sample-corners" strokeWidth="2" stroke="var(--driver)">
            <path d={'M'+(x-2)+' '+(y+5)+'v-7h7M'+(x+w-5)+' '+(y+h+2)+'h7v-7'}/>
            <rect x={x+w-5} y={y+h-5} width="4" height="4" fill="var(--driver)" stroke="none"/>
          </g>}
        </g>:<g transform="translate(103 44)" stroke="currentColor" strokeWidth="1.6">
          <rect width="74" height="59" rx="6" strokeDasharray="4 4"/>
          <path d="M0 13h74M6 7h5m4 0h5"/>
          <path d={s.phase==='New'||s.phase==='Registered'?'M37 24v23M25 36h24':'M25 34l8 9 16-16'} strokeWidth="3" strokeLinecap="round"/>
        </g>}
      </svg>
      <div>
        <small>{live?'Title':'Class'}</small>
        <b>{live?viewTitles[s.title]:label}</b>
        <small>{visibility}{live&&' · '+(s.visible?'Preview':'Outline')}</small>
        {live&&<><b>{s.width} × {s.height}</b>
        <small>{s.read?'Last pixel · '+(s.width-1)+', '+(s.height-1):'Target client size'}</small></>}
      </div>
    </div>
    <div className="flow-row sample-lifetime">
      <Cell title="Class" text={registered?'Ready':'None'} lit={registered}/>
      <Cell title="HWND" text={live?'Live':s.width?'Expired':'None'} lit={live}/>
      <Cell title="Style" text={live?visibility:'—'} lit={s.visible}/>
    </div>
  </>;
}

function JobBoard({s}:{s:JobState}){
  const {spec,phase,done}=jobDetails(s);
  const child=s.id==='childRun';
  const title=child?'Process':'Worker';
  const count=Number(s.handle)+Number(s.primary);
  const position=spec?s.elapsed/spec.duration*100:0;
  const state=(held:boolean)=>!spec?'—':held?'Open':'Closed';
  const query=s.observed<0?'No result read':s.observed===259?'Last read · 259 · STILL_ACTIVE':'Last read · '+s.observed+' · '+spec?.result;
  return <div className="job-board">
    <div className="flow-heading">
      <Icon name={child?'dialog':'sequence'} size={17}/>{spec?.name??title}<b>{phase}</b>
    </div>
    <div className="job-time" data-done={done}>
      <div><span>Sample clock</span><b>{s.elapsed} ms</b></div>
      <div className="job-track" aria-hidden="true">
        <i style={{width:position+'%'}}><em/></i>
      </div>
      <div><span>Start · 0</span><span>{spec?'Signal · '+spec.duration+' ms':'No job'}</span></div>
    </div>
    {child?<div className="flow-row">
      <Cell title="hProcess" text={state(s.handle)} lit={s.handle}/>
      <Cell title="hThread" text={state(s.primary)} lit={s.primary}/>
      <Cell title="Timeout" text={s.timedOut?'Seen':'—'} lit={s.timedOut}/>
    </div>:<div className="flow-row">
      <Cell title="Handle" text={state(s.handle)} lit={s.handle}/>
      <Cell title="TID" text={s.checkedThread?'6104':'—'} lit={s.checkedThread}/>
      <Cell title="PID" text={s.checkedOwner?'4200':'—'} lit={s.checkedOwner}/>
    </div>}
    <div className="job-reading" data-final={s.observed>=0&&s.observed!==259}>
      <span>{query}</span>
      <small>{count} open {count===1?'handle':'handles'}</small>
    </div>
  </div>;
}

function Content({s}:{s:Flow}){
  switch(s.id){
    case 'sharedRead':case 'reservation':case 'settingRead':case 'streamEnd':return <ResourceBoard state={s}/>;
    case 'childRun':case 'workerRun':return <JobBoard s={s}/>;
    case 'viewLife':return <DesktopSample s={s}/>;
    case 'folder':return <Folder s={s}/>;
    case 'response':return <Response s={s}/>;
    case 'clock':return <Timing s={s}/>;
    case 'shapes':return <Shape s={s}/>;
    case 'coordinates':return <Tiles s={s}/>;
    case 'board':return <>
      <div className="flow-row">
        <Cell title="Clipboard" text={s.open?'Open':'Closed'} lit={s.open}><Icon name="dialog"/></Cell>
        <Cell title="Borrowed" text={s.borrowed?s.locks+' locks':'None'} lit={s.borrowed}><Icon name="ram"/></Cell>
        <Cell title="Local copy" text={s.copied?'Atlas':'Empty'} lit={s.copied}><Icon name="folder"/></Cell>
      </div>
      {s.verified&&<small>Final unlock checked · NO_ERROR</small>}
    </>;
    case 'moduleData':return <>
      <div className="flow-row">
        <Cell title="Find" text={s.slot<0?'—':s.slot===2?'Missing':'HRSRC'} lit={s.slot===0||s.slot===1}/>
        <Cell title="Load" text={s.loaded?'Data':'—'} lit={s.loaded}/>
        <Cell title="Lock" text={s.pointer?'Pointer':'—'} lit={s.pointer}/>
      </div>
      {s.pointer&&s.size>0?<div className="flow-palette">
        {['#16b3cf','#9284ff','#ffc680','#ff7997'].slice(0,s.size/3).map((color,i)=>
          <span key={color}><i style={{background:color}}/>{i+1}</span>)}
      </div>:<small>{s.size?s.size+' bytes · '+s.size/3+' triples':'Size unknown'}</small>}
    </>;
    case 'quit':return <div className="flow-row">
      <Cell title="Queue" text={s.code<0||s.exited?'Empty':'WM_QUIT'} lit={!s.exited&&s.code>=0}/>
      <Cell title="Peek" text={s.observed?'Found':s.emptyCheck?'Empty':'—'} lit={s.observed}/>
      <Cell title="Loop" text={s.exited?'Exit '+s.code:'Active'} lit={s.exited}/>
    </div>;
    case 'power':{
      const limit=Math.max(3,s.system,s.display);
      return <>
        <Meter title="System" limit={2} max={limit} value={s.system}/>
        <Meter title="Display" limit={1} max={limit} value={s.display}/>
        <small>{s.closed?'Handle released':'Markers show the target counts before release.'}</small>
      </>;
    }
    case 'reports':return <>
      <div className="flow-row">
        {slots.map(i=><Cell key={i} title={['First','Second','Running'][i]??''}
          lit={s.phase>=i} text={s.observations&(1<<i)?'Read':s.phase>=i?'Sent':'Waiting'}/>)}
      </div>
      <small>Observer · {s.observed<0?'Starting':reportLabels[s.observed]}</small>
    </>;
    case 'settings':return <>
      <div className="flow-heading">{s.item===-1?'Key snapshot':s.item===2?'No more items':s.item===0?'Mode':'FontScale'}
        <b>{s.closed?'Closed':s.measured?'2 values':'Limits unknown'}</b></div>
      {s.item===0||s.item===1?<><Meter title="Bytes" value={s.capacity} max={12} limit={s.item===0?10:4}/>
        <small>Data capacity · marker at {s.item===0?10:4} required bytes</small></>:
        <small>Mode · 10 bytes / FontScale · 4 bytes</small>}
    </>;
    case 'recordsHeld':return <>
      <div className="flow-heading">Event handles<b>Query · {s.phase}</b></div>
      <div className="flow-row">
        {slots.map(i=><Cell key={i} title={'Slot '+i} text={s.slots[i]||'—'} lit={!!s.slots[i]}/>)}
      </div>
      <small>{s.index} of 3 retrieved</small>
    </>;
    case 'startup':return <>
      <div className="flow-row">
        <Cell title="Negotiated" text={s.version<0?'—':'2.'+s.version} lit={s.starts>0}/>
        <Cell title="Ceiling" text={s.version<0?'—':'2.2'}/>
        <Cell title="Owed" text={String(s.starts)} lit={!s.starts}/>
      </div>
      <small>Latest WSADATA · one cleanup per success</small>
    </>;
    case 'properties':return <>
      <div className="flow-row">
        {['Size','Title','Kind'].map((label,i)=><Cell key={label} title={label} lit={s.key===i}
          text={s.key===i?['UInt64','String','Empty'][i]??'—':'—'}/>)}
      </div>
      <small>Variant · {s.key<0?'cleared':resultTypes[s.key]}</small>
    </>;
    case 'processHandles':return <>
      <div className="flow-row">
        <Cell title="Result" text={s.phase} lit={s.phase==='Open'}/>
        <Cell title="Owned" text={s.phase==='Open'?processRequests[0].handle:'None'} lit={s.phase==='Open'}/>
        <Cell title="ID read" text={s.observed?String(processRequests[0].pid):'—'} lit={s.observed}/>
      </div>
      <small>{s.phase==='Invalid'?'Idle · error 87':s.phase==='Denied'?'Helper · error 5':
        s.compared?'Helper denied · viewer allowed':'One handle slot · viewer running'}</small>
    </>;
    case 'accounting':return <>
      <div className="flow-heading">{s.rows.length?s.rows.map(n=>'T'+n).join(' + '):'No rows'}<b>CPU time · ms</b></div>
      <Meter title="Ledger" value={s.rows.length*750} limit={1000} max={1500}/>
      <Meter title="Job" value={s.job<0?0:s.job===1?1500:750} limit={1000} max={1500}/>
      <small>Marker · 1,000 ms on the clock</small>
    </>;
    case 'collection':return <div className="flow-row">
      <Cell title="Producer" text={s.complete?'Done':'Open'} lit={!s.complete}/>
      <Cell title="Buffer" text={s.items||'Empty'} lit={!!s.items}/>
      <Cell title="Last copy" text={s.last||'Empty'} lit={!!s.last}/>
    </div>;
  }
}

export function FlowBoard({state}:{state:Flow}){
  return <div className="flow-board" data-flow={state.id}><Content s={state}/></div>;
}
