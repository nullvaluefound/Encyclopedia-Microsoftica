import { useId, useRef, useState } from 'react';
import type { Illustration as Picture } from '../../domain/content/catalog-schema.ts';
import { bounds, probes, sample, treeLevels, type Area, type Drawing, type Point } from '../../domain/illustration.ts';
import { Icon } from './Icon';
import { PoolSizes, ProcessorGroups, ResidentSet, Topology } from './HardwareFigures';
import { Reservation } from './MemoryFigures';
import { ControlFigure } from './ControlFigures';
import { MediaFigure } from './MediaFigures';
import { MessageFigure } from './MessageFigures';
import { PrintFigure } from './PrintFigures';
import { EnergyFigure } from './EnergyFigures';
import { IdentityFigure } from './IdentityFigures';
import { FileCapsFigure } from './FileCapsFigures';
import { WinMsgFigure } from './WinMsgFigures';
import { NetListFigure } from './NetListFigures';
import { ExecutableFigure } from './ExecutableFigures';
import { SchedTimeFigure } from './SchedTimeFigures';
import { UserDeskFigure } from './UserDeskFigures';
import { ObjectEventFigure } from './ObjectEventFigures';
import { DriverIOFigure } from './DriverIOFigures';
import { LaunchFigure } from './LaunchFigures';
import { AsyncReadFigure } from './AsyncReadFigures';
import { WinTreeFigure } from './WinTreeFigures';
import { BitViewFigure } from './BitViewFigures';
import { VmDataFigure } from './VmDataFigures';
import { SharePathFigure } from './SharePathFigures';
import { FileListFigure } from './FileListFigures';
import { GdiSetFigure } from './GdiSetFigures';
import { HttpBodyFigure } from './HttpBodyFigures';
import { PageSetFigure } from './PageSetFigures';
import { ImagingFigure } from './ImagingFigures';
import { RemoteDesktopFigure } from './RemoteDesktopFigures';
import { AccessControlFigure } from './AccessControlFigures';
import { PowerShellFigure } from './PowerShellFigures';
import { DeviceTreeFigure } from './DeviceTreeFigures';
import { EventFlowFigure } from './EventFlowFigures';
import { ShellItemFigure } from './ShellItemFigures';
import { DirectWriteFigure } from './DirectWriteFigures';
import { MouseInputFigure } from './MouseInputFigures';
import { NativeContractFigure } from './NativeContractFigures';
import { MetricsFigure } from './MetricsFigures';
import { WebHostFigure } from './WebHostFigures';
import { ManifestFigure } from './ManifestFigures';
import { SchedulerFigure } from './SchedulerFigures';
import { CalendarFigure } from './CalendarFigures';
import { ServiceFigure } from './ServiceFigures';
import { RasterFigure } from './RasterFigures';
import { SubsystemFigure } from './SubsystemFigures';
import { InstrumentFigure } from './InstrumentFigures';
import { TermFigure } from './TermFigures';
import { DisplayFigure } from './DisplayFigures';
import { JournalFigure } from './JournalFigures';
import { GeometryFigure } from './GeometryFigures';
import { SetupFigure } from './SetupFigures';
import { StorageFigure } from './StorageFigures';
import { FabricFigure } from './FabricFigures';
import { BridgeFigure } from './BridgeFigures';
import { DesktopFigure } from './DesktopFigures';
import { TextFigure } from './TextFigures';
import { WorkFigure } from './WorkFigures';
import { SystemFigure } from './SystemFigures';
import { AutomationFigure } from './AutomationFigures';
import { ManagedFigure } from './ManagedFigures';
import { PathFigure } from './PathFigures';
import { SettingsFigure } from './SettingsFigures';
import { NetworkFigure } from './NetworkFigures';
import { Cycle, DirectoryNames, PropertyArray, Replicas, SiteBranches } from './DirectoryFigures';

function Probe({area}:{area:Area}) {
  const {width,height}=area;
  const points=probes(area);
  const [position,set]=useState<Point>(points[0]??{x:0,y:0});
  const ref=useRef<SVGSVGElement>(null);
  const hint=useId();
  const id=useId();
  const scale=Math.min(250/width,114/height);
  const w=scale*width,h=scale*height;
  const {x,y,state,inside}=sample(area,position);
  const tiles=area.kind==='update'?area.tiles:[];
  const box=bounds(tiles);
  const axes:Record<string,Point>={
    ArrowDown:{x:0,y:1},ArrowUp:{x:0,y:-1},ArrowLeft:{x:-1,y:0},ArrowRight:{x:1,y:0},
  };
  const selected=points.findIndex(p=>p.x===x && p.y===y);
  function selectNext() {
    const next=points[(selected+1)%points.length];
    if(next)set(next);
  }
  return <div className="probe">
    <button type="button" className="probe-canvas"
      aria-label="Probe a pixel" aria-describedby={hint}
      onKeyDown={e=>{
        const direction=Object.hasOwn(axes,e.key)?axes[e.key]:undefined;
        if(!direction && e.key!=='Home' && e.key!=='End')return;
        e.preventDefault();
        const step=e.shiftKey?10:1;
        set(direction?{x:x+direction.x*step,y:y+direction.y*step}:
          e.key==='Home'?{x:0,y:0}:{x:width-1,y:height-1});
      }}
      onClick={e=>{
        const transform=ref.current?.getScreenCTM();
        if(e.detail===0||!transform){selectNext();return;}
        const local=new DOMPoint(e.clientX,e.clientY).matrixTransform(transform.inverse());
        set({x:local.x/scale,y:local.y/scale});
      }}>
      <svg viewBox={[-10,-10,w+20,h+20].join(' ')} ref={ref} aria-hidden="true">
        <defs><pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse">
          <path d="M0 6L6 0" stroke="currentColor" strokeWidth="1.5"/>
        </pattern></defs>
        <rect width={w} height={h} fill="var(--selected)" stroke="var(--control)"/>
        {Array.from({length:9},(_,i)=><path key={'grid'+String(i)}
          d={'M'+w*(i+1)/10+' 0v'+h+'M0 '+h*(i+1)/10+'h'+w}
          fill="none" stroke="var(--control)" opacity=".3" strokeWidth=".6"/>)}
        {tiles.map(tile=><rect key={tile.left+'-'+tile.top}
          x={tile.left*scale} y={tile.top*scale} width={(tile.right-tile.left)*scale} height={(tile.bottom-tile.top)*scale}
          fill={'url(#'+id+')'} stroke="currentColor"/>)}
        {box&&<rect x={box.left*scale} y={box.top*scale}
          width={(box.right-box.left)*scale} height={(box.bottom-box.top)*scale}
          fill="none" stroke="var(--warning)" strokeWidth="2" strokeDasharray="5 4"/>}
        <g transform={`translate(${x*scale} ${y*scale})`}>
          <path d={`M${-x*scale} 0h${w}M0 ${-y*scale}v${h}`} stroke="var(--ink)" strokeDasharray="2 3"/>
          <circle r="5" fill="var(--panel)" stroke="var(--ink)" strokeWidth="2"/>
          <circle r="2" fill="var(--ink)"/>
        </g>
      </svg>
    </button>
    <div className="probe-result" role="status" data-inside={inside}>
      <b>({x}, {y})</b><span>{state}</span>
    </div>
    <div className="actions">
      {points.map((p,i)=><button type="button" key={p.name} aria-pressed={selected===i} onClick={()=>set(p)}>{p.name}</button>)}
    </div>
    <small>{width} × {height} px · {area.kind==='client'?'Right and bottom edges are exclusive.':
      box?'Hatching marks the update region. Dashes outline its bounds.':'The update region is empty.'}</small>
    <small id={hint}>Click the grid or use arrow keys. Shift moves 10 pixels. Enter cycles through the sample points.</small>
  </div>;
}

function Scaling({picture}:{picture:Drawing<'dpi'>}) {
  const {dip,dpi}=picture;
  const size=dip*dpi/96;
  return <div className="scale-example">
    {[dip,size].map((width,i)=><div key={i===0?'logical':'target'}>
      <span className="scale-icon"><Icon name="layers" size={width}/></span>
      <b>{width} {i===0?'DIP':'px'}</b>
    </div>)}
    <span className="scale-formula">× {dpi} / 96 <Icon name="next" size={16}/></span>
  </div>;
}

function Tree({tree}:{tree:Drawing<'tree'>}) {
  const levels=treeLevels(tree);
  const positions:Point[]=[];
  for(const [depth,row] of levels.entries()) {
    for(const [col,id] of row.entries())positions[id]={x:324*(col+.5)/row.length,y:17+depth*44};
  }
  const description=tree.items.map(item=>{
    const parent=tree.items[item.parent];
    return (parent?parent.name+' to ':'')+item.name+(item.highlight?' (selected)':'');
  }).join('. ');
  return <svg viewBox={'0 0 324 '+(levels.length*44-9)} className="tree-example" role="img" aria-label={description}>
    <title>{description}</title>
    {tree.items.map((item,i)=>{
      const parent=positions[item.parent],point=positions[i];
      if(!parent||!point)return null;
      return <path key={item.name} d={`M${parent.x} ${parent.y+14}v8H${point.x}V${point.y-14}`}
        stroke="currentColor" fill="none" strokeWidth="1.5"/>;
    })}
    {tree.items.map((item,i)=>{
      const point=positions[i];
      if(!point)return null;
      return <g transform={`translate(${point.x} ${point.y})`} key={item.name} data-on={item.highlight}>
        <rect x="-61" y="-14" width="122" height="28" rx="5"/>
        <text x="0" y="4.5" textAnchor="middle">{item.highlight?'✓ ':''}{item.name}</text>
      </g>;
    })}
  </svg>;
}

function Quantity({picture}:{picture:Drawing<'quantity'>}){
  const {count,total,unit,label}=picture;
  const portion=total===null||total===0?undefined:100*count/total;
  return <div className="quantity-example">
    <div className="arc">
      <svg viewBox="0 0 84 84" aria-hidden="true">
        <circle cy="42" cx="42" r="36" fill="none" stroke="var(--border)" strokeWidth="6"
          strokeDasharray={portion===undefined?'4 4':undefined}/>
        {portion!==undefined && <circle cy="42" cx="42" r="36" fill="none" stroke="currentColor" strokeWidth="6"
          transform="rotate(-90 42 42)" pathLength="100" strokeDasharray={portion+' 100'}/>}
      </svg>
      <b>{portion===undefined?'–':Math.round(portion)+'%'}</b>
    </div>
    <div><strong>{label} · {count} {unit}</strong>
      <small>{total===null?'Unknown total':total===0?'No entries':('Total · '+total+' '+unit)}</small>
      {portion!==undefined&&<small>{count} ÷ {total} × 100</small>}
    </div>
  </div>;
}

function Schedule({picture}:{picture:Drawing<'schedule'>}) {
  return <div className="event-example">
    <b>{picture.unit}</b>
    <div>
      {picture.times.map((time,i)=><span key={time} data-on={picture.shown.includes(i)}>
        <i>{picture.shown.includes(i)?<Icon name="check" size={14}/>:null}</i>
        {picture.shown.includes(i)&&<span className="sr">Selected · </span>}{time}
      </span>)}
    </div>
  </div>;
}

function Queue({picture}:{picture:Drawing<'queue'>}){
  const {running,queued,cancel}=picture;
  return <div className="callback-example">
    {Array.from({length:running+queued},(_,i)=>{
      const stopped=cancel&&i>=running;
      return <div key={'callback-'+String(i)} data-on={!stopped}>
        <small>Task {i+1}</small>
        <span>{i>=running?'Queued':'Running'}</span>
        <Icon name="next" size={18}/>
        <b><Icon name={stopped?'close':'check'} size={15}/>{stopped?'Canceled':'Done'}</b>
      </div>;
    })}
  </div>;
}

function Transport({picture}:{picture:Drawing<'transport'>}){
  return <div className="bytes-example">
    <div><b>Two writes</b>
      <div>{picture.messages.map((value,i)=><span key={'input'+String(i)}>{value}</span>)}</div>
    </div>
    <div><b>{picture.stream?'Stream':'Datagrams'}</b>
      <div data-stream={picture.stream}>
        {picture.stream?[...picture.messages.join('')].map((c,i)=><span key={c+String(i)}>{c}</span>):
          picture.messages.map((value,i)=><span key={'output'+String(i)}>{value}</span>)}
      </div>
    </div>
    <small>{picture.stream?'Read boundaries can fall between any two bytes.':'Each write represents a separate message. Delivery can fail or arrive out of order.'}</small>
  </div>;
}

export function Illustration({picture}:{picture:Picture}) {
  switch(picture.kind){
    case 'identity':return <IdentityFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'filecaps':return <FileCapsFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'message':return <WinMsgFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'netlist':return <NetListFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'executable':return <ExecutableFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'schedtime':return <SchedTimeFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'userdesk':return <UserDeskFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'objevent':return <ObjectEventFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'driverio':return <DriverIOFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'launch':return <LaunchFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'asyncread':return <AsyncReadFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'wintree':return <WinTreeFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'bitview':return <BitViewFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'vmdata':return <VmDataFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'sharepath':return <SharePathFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'filelist':return <FileListFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'gdiset':return <GdiSetFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'httpbody':return <HttpBodyFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'pageset':return <PageSetFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'bitmapview':return <ImagingFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'remoteview':return <RemoteDesktopFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'accessview':return <AccessControlFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'psview':return <PowerShellFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'pnpview':return <DeviceTreeFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'eventflow':return <EventFlowFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'shellinfo':return <ShellItemFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'textflow':return <DirectWriteFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'pointerlab':return <MouseInputFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'nativeops':return <NativeContractFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'metrics':return <MetricsFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'webhost':return <WebHostFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'manifest':return <ManifestFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'scheduler':return <SchedulerFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'calendar':return <CalendarFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'service':return <ServiceFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'raster':return <RasterFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'subsystem':return <SubsystemFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'instrument':return <InstrumentFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'term':return <TermFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'display':return <DisplayFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'journal':return <JournalFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'geometry':return <GeometryFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'setup':return <SetupFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'storage':return <StorageFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'fabric':return <FabricFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'bridge':return <BridgeFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'desktop':return <DesktopFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'text':return <TextFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'work':return <WorkFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'system':return <SystemFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'automation':return <AutomationFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'managed':return <ManagedFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'paths':return <PathFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'settings':return <SettingsFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'networking':return <NetworkFigure key={picture.scene+picture.chosen} picture={picture}/>;
    case 'energy':return <EnergyFigure key={picture.chosen} picture={picture}/>;
    case 'printing':
    case 'jobs':return <PrintFigure key={picture.chosen} picture={picture}/>;
    case 'controls':return <ControlFigure picture={picture}/>;
    case 'media':return <MediaFigure picture={picture}/>;
    case 'communication':return <MessageFigure picture={picture}/>;
    case 'cycle':return <Cycle picture={picture}/>;
    case 'directory':return <DirectoryNames picture={picture}/>;
    case 'branches':return <SiteBranches picture={picture}/>;
    case 'replicas':return <Replicas picture={picture}/>;
    case 'property':return <PropertyArray picture={picture}/>;
    case 'topology':return <Topology picture={picture}/>;
    case 'processors':return <ProcessorGroups picture={picture}/>;
    case 'pools':return <PoolSizes picture={picture}/>;
    case 'residency':return <ResidentSet key={picture.chosen} picture={picture}/>;
    case 'reservation':return <Reservation committed={picture.committed}/>;
    case 'update':
    case 'client':return <Probe area={picture}/>;
    case 'dpi':return <Scaling picture={picture}/>;
    case 'tree':return <Tree tree={picture}/>;
    case 'quantity':return <Quantity picture={picture}/>;
    case 'schedule':return <Schedule picture={picture}/>;
    case 'queue':return <Queue picture={picture}/>;
    case 'transport':return <Transport picture={picture}/>;
  }
}
