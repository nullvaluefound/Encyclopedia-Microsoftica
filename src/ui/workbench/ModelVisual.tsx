import type { Lab as LabModel } from '../../domain/content/catalog-schema.ts';
import { Illustration } from './Illustration';
import { Uptime } from './Uptime';
import { SystemFolder } from './BitViewFigures';
import { FileRange,ReadWait } from './AsyncReadFigures';
import { ByteSpan, MappingView, RegionRun } from './MemoryFigures';
import { PortFigure } from './NetworkFigures';
import { ConsoleCells } from './TermFigures';

type Choice = {value:string; index:number;factor?:string|undefined};

function Meter({label,value,total,mark,unit}:{label:string;value:number;total:number;mark?:number;unit:string}){
  return <div className="meter-row">
    <span>{label}</span><span aria-hidden="true" className="meter"><i style={{width:100*value/total+'%'}}/>
    {mark!==undefined && <em style={{left:100*mark/total+'%'}}/>}</span>
    <b>{value} {unit}</b>
  </div>;
}
function Strip({label,cells,active}:{label:string;cells:string[];active:number[]}) {
  return <div className="model-strip"><span>{label}</span>
    <div>{cells.map((cell,i)=><span key={cell+'-'+String(i)} data-on={active.includes(i)}>
      {active.includes(i)&&<span className="sr">Selected · </span>}{cell}</span>)}</div>
  </div>;
}
export function Visual({lab,choice}:{lab:LabModel;choice:Choice}){
  const option=lab.options[choice.index];
  const rows=option?.diagram;
  if(option?.illustration)return <>
    <Illustration picture={option.illustration}/>
    <details className="model-table">
      <summary>Show data</summary>
      {rows?.map(row=><Strip key={row.label} {...row}/>)}
    </details>
  </>;
  const n=Number(choice.value);
  const calc=lab.calculation;
  const other=Number(choice.factor??(calc&&'factor'in calc?calc.factor.initial:0));
  const range=Array.from({length:8},(_,i)=>i);
  switch(lab.calculation?.kind){
    case 'sysdir':return <SystemFolder key={n} size={n}/>;
    case 'slice':return <FileRange key={n+'-'+other} size={n} start={other}/>;
    case 'overlap':return <ReadWait key={n} wait={n}/>;
    case 'uptime':return <Uptime key={n} budget={n}/>;
    case 'cells':return <ConsoleCells key={n} count={n}/>;
    case 'port':return <PortFigure value={n}/>;
    case 'margin':return <>
          <Meter label="Capacity" value={8192} total={8192} unit="MiB"/>
          <Meter label="Available" value={2048} total={8192} unit="MiB"/>
          <Meter label="Plan" value={n} total={8192} mark={2048} unit="MiB"/>
          <small>The marker shows the captured available amount. All bars use the same scale.</small>
        </>;
    case 'span':return <ByteSpan key={n+'-'+other} length={n} base={other}/>;
    case 'failure':return <>
      <Strip label="Entry" cells={['1','2','3']} active={[Math.min(n,3)-1]}/>
      <Strip label="Policy" cells={['Restart · 1 s','Restart · 5 s','None']} active={[Math.min(n,3)-1]}/>
      <small>{n>3?'Repeated final entry':'Matching entry'} · 60 seconds without a failure resets the count.</small>
    </>;
    case 'label':{
      const copied=Math.min(8,n-1);
      return <>
        <Strip label="Letters" cells={[...'Settings']} active={range.slice(0,copied)}/>
        <Strip label="Destination" cells={['Settings'.slice(0,copied),'Null',n-copied-1+' spare']} active={[0,1]}/>
        <Meter label="Positions" value={copied+1} total={16} mark={n} unit="used"/>
      </>;
    }
    case 'taskbar':return <>
      <Meter label="Tiles" value={n} total={other} unit={'of '+other}/>
      <Meter label="Button" value={Math.round(10000*n/other)/100} total={100} unit="%"/>
      <Strip label="Stage" cells={['Start','Render','Full','Dismiss']} active={[n===0?0:n===other?2:1]}/>
      <small>{other-n} tiles left. A separate state change clears the indicator.</small>
    </>;
    case 'array':return <>
      <Strip label="Index" cells={['5','6','7']} active={[n-5]}/>
      <Strip label="Values" cells={['12','24','36']} active={[n-5]}/>
      <small>{n>=5&&n<=7?'Selected position '+(n-4)+' of 3':'No element at index '+n}</small>
    </>;
    case 'stream':return <>
      <Strip label="Source" cells={[...'ATLAS']} active={range.slice(0,Math.min(5,n))}/>
      <Strip label="Buffer" cells={range.map(i=>i<n?('ATLAS'[i]??'–'):'·')} active={range.slice(0,Math.min(5,n))}/>
      <Meter label="Received" value={Math.min(5,n)} mark={n} total={8} unit="B"/>
      <small>The mark shows the requested byte count. A dash means no byte was available.</small>
    </>;
    case 'clusters':return <>
      <Strip label="One cluster" cells={range.map(i=>String(i+1))} active={range}/>
      <small>8 sectors × 512 bytes = 4 KiB</small>
      <Meter label="Clusters" value={n} total={4096} unit=""/>
      <Meter label="Capacity" value={4*n} total={16384} unit="KiB"/>
    </>;
    case 'delay':return <>
      <Meter label="Requested" value={n} total={10000} unit="ms"/>
      <Strip label="Conversion" cells={[n+' ms','× −10000','−'+(10000*n)]} active={[2]}/>
      <Strip label="Period" cells={[other+' ms',other?'Periodic':'One-shot']} active={[1]}/>
      <Strip label="Due at" cells={(other?[n,n+other,n+2*other]:[n]).map(t=>t+' ms')} active={[0]}/>
      <small>Timing accuracy depends on hardware and scheduling.</small>
    </>;
    case 'read': {
      const max=Math.max(n,96);
      return <>
        <Meter label="Requested" value={n} total={max} mark={96} unit="B"/>
        <Meter label="Received" value={Math.min(n,96)} total={max} mark={96} unit="B"/>
        <Meter label="Remaining" value={Math.max(0,96-n)} total={max} mark={96} unit="B"/>
        <small>Vertical line · end of file at 96 bytes</small>
      </>;
    }
    case 'interval':return <>
      <Strip label="Elapsed" cells={['500,000 ticks']} active={[0]}/>
      <Strip label="Unit size" cells={[choice.value+' ticks']} active={[0]}/>
      <Strip label="Division" cells={[Math.floor(500000/n)+' whole',500000%n+' left']} active={[0]}/>
    </>;
    case 'pages':return <>
      <Meter label="Pages" value={n} total={Math.max(n,16)} mark={16} unit=""/>
      <Strip label="Page size" cells={['4 KiB','× '+choice.value]} active={[1]}/>
      <Strip label="Total" cells={[n*4+' KiB',n*4096+' B']} active={[0,1]}/>
      <small>Vertical line · allocation granularity at 16 pages</small>
    </>;
    case 'peek':return <>
      <Strip label="Pipe before" cells={[...'PLANET']} active={[]}/>
      <Strip label="Preview" cells={range.map(i=>i<n?'PLANET'[i]??'–':'–')} active={range.slice(0,Math.min(6,n))}/>
      <Strip label="Pipe after" cells={[...'PLANET']} active={[]}/>
    </>;
    case 'wait':return <>
      <Meter label="Timeout" value={n} total={100} mark={30} unit="ms"/>
      <Meter label="Elapsed" value={Math.min(n,30)} total={100} mark={30} unit="ms"/>
      <small>Vertical line · signal at 30 ms</small>
      <Strip label="First" cells={['Deadline','Signal']} active={[n<30?0:1]}/>
    </>;
    case 'capacity':return <>
      <Strip label="Required" cells={['1','2','3','4']} active={[]}/>
      <Strip label="Capacity" cells={['1','2','3','4']} active={range.slice(0,n)}/>
      <small>Each square represents a byte of buffer capacity.</small>
    </>;
    case 'threshold':return <>
      <Meter label="Threshold" value={n} total={100} mark={35} unit="%"/>
      <Meter label="Battery" value={35} total={100} mark={35} unit="%"/>
      <small>Vertical line · reported charge at 35%</small>
      <Strip label="Warn" cells={['No','Yes']} active={[n<35?0:1]}/>
    </>;
    case 'guest':return <>
      <Meter label="Prediction" value={n} total={Math.max(16,n)} mark={4} unit=""/>
      <Meter label="Guest" value={4} total={Math.max(16,n)} mark={4} unit=""/>
      <Meter label="Host" value={16} total={Math.max(16,n)} mark={4} unit=""/>
      <small>Vertical line · four virtual processors in this guest</small>
    </>;
    case 'release':return <>
      <Strip label="Free before" cells={['1','2','3','4']} active={[0]}/>
      <Meter label="Requested" value={n} total={8} mark={3} unit=""/>
      <Strip label="Free after" cells={['1','2','3','4']} active={range.slice(0,n>3?1:n+1)}/>
      <small>Vertical line · maximum increase of 3</small>
    </>;
    case 'package':return <>
      <Meter label="Text" value={32} total={64} unit=""/>
      <Meter label="With NUL" value={33} total={64} unit=""/>
      <Meter label="Capacity" value={n} total={64} mark={33} unit=""/>
      <small>Vertical line · 33 wide elements including the final zero</small>
    </>;
    case 'utc':return <>
      <Meter label="Day elapsed" value={n} total={86400} unit="s"/>
      <Strip label="Calendar" cells={[n===86400?'2 Jan':'1 Jan','2025','UTC']} active={[0]}/>
      <Strip label="Time" cells={[Math.floor(n/3600)%24+' h',Math.floor(n%3600/60)+' min',n%60+' s']} active={[0,1,2]}/>
    </>;
    case 'text':return <>
      <Strip label="Prefix" cells={[...'WINDOW']} active={range.slice(0,n)}/>
      <Meter label="Width" value={9*n} total={54} unit="px"/>
      <Meter label="Height" value={18} total={54} unit="px"/>
    </>;
    case 'refresh':return <>
      <Strip label="60 Hz" cells={['1','2','3','4']} active={range.slice(0,n)}/>
      <Meter label="Interval" value={Number((n*1000/60).toFixed(2))} total={66.67} unit="ms"/>
      <small>Each cell represents one nominal refresh period.</small>
    </>;
    case 'heap':return <>
      <Strip label="One block" cells={[n+(n===1?' record':' records'),'× '+other+' B']} active={[0,1]}/>
      <Meter label="Requested" value={n*other} total={Math.max(4096,n*other)} mark={4096} unit="B"/>
      <Strip label="Lifetime" cells={['Allocate','Measure','Release']} active={[1]}/>
      <small>Marker · 4 KiB of requested bytes. The model leaves allocator overhead out of the count.</small>
    </>;
    case 'region':return <RegionRun number={n}/>;
    case 'view':return <MappingView amount={n}/>;
    case 'packet':return <>
      <Meter label="Wait budget" value={n} total={Math.max(16,n)} mark={12} unit="ms"/>
      <Strip label="Completion" cells={['12 ms','512 bytes','Key 7']} active={n<12?[]:[0,1,2]}/>
      <Strip label="Worker" cells={['No packet','Read collected']} active={[n<12?0:1]}/>
      <small>Vertical line · packet arrival</small>
    </>;
    case 'quota':return <>
      <Meter label="Volume free" value={32} total={40} unit="GiB"/>
      <Meter label="Caller free" value={6} total={40} unit="GiB"/>
      <Meter label="Proposed size" value={n} total={40} mark={6} unit="GiB"/>
      <small>Vertical line · quota remaining</small>
    </>;
    case 'audio':return <>
      <Meter label="Queued" value={120} total={480} unit="frames"/>
      <Meter label="Available" value={360} total={480} unit="frames"/>
      <Meter label="Packet" value={n} total={480} mark={360} unit="frames"/>
      <small>Vertical line · 360 free frames in the render buffer</small>
    </>;
    default:return rows?.map(row=><Strip key={row.label} {...row}/>);
  }
}
