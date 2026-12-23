import type { Illustration } from './content/catalog-schema.ts';
import { identityResult } from './identity-model.ts';
import { filecapsResult } from './filecaps-model.ts';
import { winmsgResult } from './winmsg-model.ts';
import { netlistResult } from './netlist-model.ts';
import { executableResult } from './executable-model.ts';
import { schedtimeResult } from './schedtime-model.ts';
import { userdeskResult } from './userdesk-model.ts';
import { objeventResult } from './objevent-model.ts';
import { driverioResult } from './driverio-model.ts';
import { launchResult } from './launch-model.ts';
import { asyncreadResult } from './asyncread-model.ts';
import { wintreeResult } from './wintree-model.ts';
import { bitviewResult } from './bitview-model.ts';
import { vmdataResult } from './vmdata-model.ts';
import { sharepathResult } from './sharepath-model.ts';
import { filelistResult } from './filelist-model.ts';
import { gdisetResult } from './gdiset-model.ts';
import { httpbodyResult } from './httpbody-model.ts';
import { pagesetResult } from './pageset-model.ts';
import { bitmapviewResult } from './bitmapview-model.ts';
import { remoteviewResult } from './remoteview-model.ts';
import { accessviewResult } from './accessview-model.ts';
import { psviewResult } from './psview-model.ts';
import { pnpviewResult } from './pnpview-model.ts';
import { eventflowResult } from './eventflow-model.ts';
import { shellinfoResult } from './shellinfo-model.ts';
import { textflowResult } from './textflow-model.ts';
import { pointerlabResult } from './pointerlab-model.ts';
import { nativeopsResult } from './nativeops-model.ts';
import { metricsResult } from './metrics-model.ts';
import { webhostResult } from './webhost-model.ts';
import { manifestResult } from './manifest-model.ts';
import { schedulerResult } from './scheduler-model.ts';
import { calendarResult } from './calendar-model.ts';
import { serviceResult } from './service-model.ts';
import { rasterResult } from './raster-model.ts';
import { subsystemResult } from './subsystem-model.ts';
import { instrumentResult } from './instrument-model.ts';
import { termResult } from './term-model.ts';
import { displayResult } from './display-model.ts';
import { journalResult } from './journal-model.ts';
import { geometryResult } from './geometry-model.ts';
import { setupResult } from './setup-model.ts';
import { storageResult } from './storage-model.ts';
import { fabricResult } from './fabric-model.ts';
import { bridgeResult } from './bridge-model.ts';
import { desktopResult } from './desktop-model.ts';
import { textResult } from './text-model.ts';
import { workResult } from './work-model.ts';
import { systemResult } from './system-model.ts';
import { automationResult } from './automation-model.ts';
import { managedResult } from './managed-model.ts';
import { pathsResult } from './path-model.ts';
import { settingsResult } from './settings-model.ts';
import { controlResult } from './control-model.ts';
import { mediaResult } from './media-model.ts';
import { messageResult } from './message-model.ts';
import { printResult } from './print-model.ts';
import { energyResult } from './energy-model.ts';
import { networkResult } from './network-model.ts';

export type Drawing<K extends Illustration['kind']>=Extract<Illustration,{kind:K}>;
export type Area=Drawing<'client'>|Drawing<'update'>;
type Tile=Drawing<'update'>['tiles'][number];
export type Point={x:number;y:number};

export function bounds(tiles:Tile[]):Tile|undefined {
  if(!tiles.length)return;
  return {
    left:Math.min(...tiles.map(r=>r.left)),top:Math.min(...tiles.map(r=>r.top)),
    right:Math.max(...tiles.map(r=>r.right)),bottom:Math.max(...tiles.map(r=>r.bottom)),
  };
}

export function contains({left,top,right,bottom}:Tile,{x,y}:Point) {
  return x>=left && y>=top && x<right && y<bottom;
}

export function sample(area:Area, {x,y}:Point) {
  const point={
    x:Math.min(area.width,Math.max(0,Math.round(x))),
    y:Math.min(area.height,Math.max(0,Math.round(y))),
  };
  const outside=point.x===area.width || point.y===area.height;
  if (outside)return {...point,state:'Outside the client',inside:false};
  if(area.kind==='client')return {...point,state:'Inside the client',inside:true};
  const box=bounds(area.tiles);
  if(!box || !contains(box,point))return {...point,state:'Outside the update bounds',inside:false};
  if(area.tiles.some(r=>contains(r,point)))return {...point,state:'In the update region',inside:true};
  return {...point,state:'Inside bounds · valid pixel',inside:false};
}

export function probes(area:Area) {
  const points:{name:string;x:number;y:number}[]=[];
  if(area.kind==='update') {
    const box=bounds(area.tiles);
    for(const [i,tile] of area.tiles.entries()) {
      points.push({name:'Tile '+(i+1),x:tile.left,y:tile.top});
    }
    if(box){
      const center={x:Math.floor((box.left+box.right)/2),y:Math.floor((box.top+box.bottom)/2)};
      points.unshift({name:'Center',...center});
      points.push({name:'Right edge',x:box.right,y:box.top});
    }else points.push({name:'Center',x:Math.floor(area.width/2),y:Math.floor(area.height/2)});
  }else{
    points.push({name:'Last pixel',x:area.width-1,y:area.height-1},{name:'Origin',x:0,y:0},
      {name:'Right edge',x:area.width,y:0},{name:'Bottom edge',x:0,y:area.height});
  }
  return points;
}

export function treeLevels(tree:Drawing<'tree'>) {
  const levels:number[][]=[];
  const depths:number[]=[];
  for(const [i,item] of tree.items.entries()) {
    if(i===0?item.parent!==-1:item.parent<0||item.parent>=i)return [];
    const level=(depths[item.parent]??-1)+1;
    depths.push(level);
    levels[level]??=[];
    levels[level].push(i);
  }
  return levels;
}

export function cycleTicks(interval:Drawing<'cycle'>['interval']) {
  return Array.from({length:9},(_,i)=>{
    const minutes=i*15;
    const time='0'+(2+Math.floor(minutes/60))+':'+String(minutes%60).padStart(2,'0');
    return {minutes,time,enabled:minutes<120&&minutes%interval===0};
  });
}

export function identityMatch(samples:Drawing<'directory'>['samples'],i:number,j:number){
  const first=samples[i],second=samples[j];
  if(!first||!second)return;
  return {
    sameObject:first.identity===second.identity,
    sameName:first.unit===second.unit && first.label===second.label,
  };
}

export function illustrationIssue(picture:Illustration,output:string) {
  switch(picture.kind){
    case 'identity':
      if(output!==identityResult(picture))return 'Inconsistent identity result';
      break;
    case 'filecaps':
      if(output!==filecapsResult(picture))return 'Inconsistent filecaps result';
      break;
    case 'message':
      if(output!==winmsgResult(picture))return 'Inconsistent message-loop result';
      break;
    case 'netlist':
      if(output!==netlistResult(picture))return 'Inconsistent netlist result';
      break;
    case 'executable':
      if(output!==executableResult(picture))return 'Inconsistent executable result';
      break;
    case 'schedtime':
      if(output!==schedtimeResult(picture))return 'Inconsistent schedtime result';
      break;
    case 'userdesk':
      if(output!==userdeskResult(picture))return 'Inconsistent userdesk result';
      break;
    case 'objevent':
      if(output!==objeventResult(picture))return 'Inconsistent objevent result';
      break;
    case 'driverio':
      if(output!==driverioResult(picture))return 'Inconsistent driverio result';
      break;
    case 'launch':
      if(output!==launchResult(picture))return 'Inconsistent launch result';
      break;
    case 'asyncread':
      if(output!==asyncreadResult(picture))return 'Inconsistent asyncread result';
      break;
    case 'wintree':
      if(output!==wintreeResult(picture))return 'Inconsistent wintree result';
      break;
    case 'bitview':
      if(output!==bitviewResult(picture))return 'Inconsistent bitview result';
      break;
    case 'vmdata':
      if(output!==vmdataResult(picture))return 'Inconsistent vmdata result';
      break;
    case 'sharepath':
      if(output!==sharepathResult(picture))return 'Inconsistent sharepath result';
      break;
    case 'filelist':
      if(output!==filelistResult(picture))return 'Inconsistent filelist result';
      break;
    case 'gdiset':
      if(output!==gdisetResult(picture))return 'Inconsistent gdiset result';
      break;
    case 'httpbody':
      if(output!==httpbodyResult(picture))return 'Inconsistent httpbody result';
      break;
    case 'pageset':
      if(output!==pagesetResult(picture))return 'Inconsistent pageset result';
      break;
    case 'bitmapview':
      if(output!==bitmapviewResult(picture))return 'Inconsistent bitmapview result';
      break;
    case 'remoteview':
      if(output!==remoteviewResult(picture))return 'Inconsistent remoteview result';
      break;
    case 'accessview':
      if(output!==accessviewResult(picture))return 'Inconsistent accessview result';
      break;
    case 'psview':
      if(output!==psviewResult(picture))return 'Inconsistent psview result';
      break;
    case 'pnpview':
      if(output!==pnpviewResult(picture))return 'Inconsistent pnpview result';
      break;
    case 'eventflow':
      if(output!==eventflowResult(picture))return 'Inconsistent eventflow result';
      break;
    case 'shellinfo':
      if(output!==shellinfoResult(picture))return 'Inconsistent shellinfo result';
      break;
    case 'textflow':
      if(output!==textflowResult(picture))return 'Inconsistent textflow result';
      break;
    case 'pointerlab':
      if(output!==pointerlabResult(picture))return 'Inconsistent pointerlab result';
      break;
    case 'nativeops':
      if(output!==nativeopsResult(picture))return 'Inconsistent nativeops result';
      break;
    case 'metrics':
      if(output!==metricsResult(picture))return 'Inconsistent metrics result';
      break;
    case 'webhost':
      if(output!==webhostResult(picture))return 'Inconsistent webhost result';
      break;
    case 'manifest':
      if(output!==manifestResult(picture))return 'Inconsistent manifest result';
      break;
    case 'scheduler':
      if(output!==schedulerResult(picture))return 'Inconsistent scheduler result';
      break;
    case 'calendar':
      if(output!==calendarResult(picture))return 'Inconsistent calendar result';
      break;
    case 'service':
      if(output!==serviceResult(picture))return 'Inconsistent service result';
      break;
    case 'raster':
      if(output!==rasterResult(picture))return 'Inconsistent raster result';
      break;
    case 'subsystem':
      if(output!==subsystemResult(picture))return 'Inconsistent subsystem result';
      break;
    case 'instrument':
      if(output!==instrumentResult(picture))return 'Inconsistent instrument result';
      break;
    case 'term':
      if(output!==termResult(picture))return 'Inconsistent term result';
      break;
    case 'display':
      if(output!==displayResult(picture))return 'Inconsistent display result';
      break;
    case 'journal':
      if(output!==journalResult(picture))return 'Inconsistent journal result';
      break;
    case 'geometry':
      if(output!==geometryResult(picture))return 'Inconsistent geometry result';
      break;
    case 'setup':
      if(output!==setupResult(picture))return 'Inconsistent setup result';
      break;
    case 'storage':
      if(output!==storageResult(picture))return 'Inconsistent storage result';
      break;
    case 'fabric':
      if(output!==fabricResult(picture))return 'Inconsistent fabric result';
      break;
    case 'bridge':
      if(output!==bridgeResult(picture))return 'Inconsistent bridge result';
      break;
    case 'desktop':
      if(output!==desktopResult(picture))return 'Inconsistent desktop result';
      break;
    case 'text':
      if(output!==textResult(picture))return 'Inconsistent text result';
      break;
    case 'work':
      if(output!==workResult(picture))return 'Inconsistent work result';
      break;
    case 'system':
      if(output!==systemResult(picture))return 'Inconsistent system result';
      break;
    case 'automation':
      if(output!==automationResult(picture))return 'Inconsistent automation result';
      break;
    case 'managed':
      if(output!==managedResult(picture))return 'Inconsistent managed result';
      break;
    case 'paths':
      if(output!==pathsResult(picture))return 'Inconsistent path result';
      break;
    case 'settings':
      if(output!==settingsResult(picture))return 'Inconsistent settings result';
      break;
    case 'networking':
      if(output!==networkResult(picture))return 'Inconsistent network result';
      break;
    case 'energy':
      if(output!==energyResult(picture))return 'Inconsistent power result';
      break;
    case 'printing':
    case 'jobs':
      if(output!==printResult(picture))return 'Inconsistent print result';
      break;
    case 'communication':
      if(output!==messageResult(picture))return 'Inconsistent message result';
      break;
    case 'media': {
      if(output!==mediaResult(picture))return 'Inconsistent media output';
      break;
    }
    case 'controls':
      if(output!==controlResult(picture))return 'Inconsistent desktop example';
      break;
    case 'cycle': {
      const count=cycleTicks(picture.interval).filter(t=>t.enabled).length;
      if(output!==picture.interval+' min · '+count+' possible starts')return 'Inconsistent interval';
      break;
    }
    case 'replicas': {
      const selected=picture.fields[picture.chosen];
      if(!selected || output!==(selected.included?'True · '+selected.name+' included':'False · '+selected.name+' omitted'))return 'Inconsistent inclusion flag';
      break;
    }
    case 'directory': {
      const item=picture.samples[picture.chosen];
      if(!item||output!==item.unit+' · GUID '+item.identity)return 'Inconsistent directory entry';
      break;
    }
    case 'branches': {
      const costs=picture.sites.map(s=>s.cost).sort((a,b)=>a-b);
      const selected=picture.sites[picture.chosen];
      if(!selected||new Set(costs).size!==3||output!==selected.cost+' · '+['lowest','middle','highest'][costs.indexOf(selected.cost)]+' cost')return 'Inconsistent link costs';
      break;
    }
    case 'property': {
      const count=picture.values.length;
      if(!picture.many&&count>1||new Set(picture.values).size!==count||
        output!==count+' value'+(count===1?'':'s')+' · '+picture.values.join(' and '))return 'Inconsistent property array';
      break;
    }
    case 'topology': {
      const answers={cache:'7 records · 4 share L3',core:'2 records · 2 per core',package:'1 record · 4 per package'};
      if(output!==answers[picture.relation])return 'Inconsistent topology record count';
      break;
    }
    case 'processors': {
      const [first,second]=picture.sizes;
      const count={first,second,all:first+second,absent:0}[picture.scope];
      if(output!==(count?count+' active processors':'0 · check last error'))return 'Inconsistent processor count';
      break;
    }
    case 'reservation':
      if(output!=='2 pages reserved · '+(picture.committed?2:0)+' committed')return 'Inconsistent commitment';
      break;
    case 'residency': {
      const {captures,chosen}=picture;
      if(captures.some((row,i)=>row.currentMiB>row.peakMiB || row.peakMiB<(captures[i-1]?.peakMiB??0)))return 'Invalid working set peak';
      const row=captures[chosen];
      if(!row||output!==row.currentMiB+' MiB current · '+row.peakMiB+' peak · '+row.privateMiB+' private')return 'Inconsistent working set';
      break;
    }
    case 'pools': {
      const {field,paged,nonpaged}=picture;
      const amount=field==='total'?paged+nonpaged:picture[field];
      if(output!==amount*256+' pages · '+amount+' MiB')return 'Inconsistent pool size';
      break;
    }
    case 'update': {
      const {tiles,width,height}=picture;
      if(tiles.some(r=>r.right<=r.left || r.bottom<=r.top || r.right>width || r.bottom>height))return 'Invalid update tile';
      const box=bounds(tiles);
      const result=box?
        `${box.right-box.left} × ${box.bottom-box.top} · (${box.left}, ${box.top}) to (${box.right}, ${box.bottom})`:
        'No pending region · zero bounds';
      if(result!==output)return 'Inconsistent update bounds';
      break;
    }
    case 'client': {
      const {width,height}=picture;
      if(output!==`${width} × ${height} · last (${width-1}, ${height-1})`)return 'Inconsistent client bounds';
      break;
    }
    case 'dpi': {
      const {dip,dpi}=picture;
      const size=dip*dpi/96;
      if(size>96||!Number.isInteger(size)||output!==dip+' DIP → '+size+' px')return 'Inconsistent scaled image';
      break;
    }
    case 'tree': {
      const levels=treeLevels(picture);
      if(!levels.length || levels.some(row=>row.length>2) || !picture.items.some(item=>item.highlight)
        || new Set(picture.items.map(item=>item.name)).size!==picture.items.length)return 'Invalid tree';
      break;
    }
    case 'quantity': {
      const {count,total}=picture;
      if(total!==null && count>total)return 'Count exceeds total';
      if(output.includes('%') && (!total || !output.includes(Math.round(100*count/total)+'%')))return 'Inconsistent percentage';
      break;
    }
    case 'schedule':
      if(new Set(picture.shown).size!==picture.shown.length||picture.shown.some(i=>i>=picture.times.length))return 'Invalid time marker';
      break;
    case 'queue': {
      const {running,queued,cancel}=picture;
      if(output!==(running+(cancel?0:queued))+' complete · '+(cancel?queued:0)+' canceled')return 'Inconsistent queue counts';
      break;
    }
    case 'transport':
      if(output.startsWith('TCP')!==picture.stream)return 'Inconsistent transport';
      break;
  }
  return undefined;
}
