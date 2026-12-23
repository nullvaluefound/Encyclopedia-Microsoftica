import type { Program } from '../domain/content/catalog-schema.ts';
import { type Flow,reportLabels,regionLabels,resultTypes,viewTitles } from '../domain/simulation/flows.ts';
import {pageState,sampleWord,type ResourceState} from '../domain/simulation/resources.ts';
import { jobDetails } from '../domain/simulation/jobs.ts';
import { type Execution,type Machine,captureSizes,cardText,deviceLabel,records,slotNames,wrapNames,wrapLines,wrapWidths } from '../domain/simulation/program.ts';
import {processRequests} from '../domain/simulation/viewer-data.ts';

export type Run=Extract<Execution,{ok:true}>;
type Fields=Record<string,string|number>;

const flag=(b:boolean)=>b?'Yes':'No';
const handle=(b:boolean)=>b?'Open':'None';
const signal=(b:boolean)=>b?'Signaled':'Clear';
const list=(a:readonly string[])=>a.join(', ')||'Empty';
const slots=(a:readonly string[])=>a.map((v,i)=>v?i+' → '+v:'').filter(Boolean).join(' · ')||'None';
const phase=(n:number)=>reportLabels[n]??'Initial';
const read=(n:number)=>n<0?'Unknown':n;
const size=(n:number)=>n+' B';
const area=(n:number)=>['Empty','Area 0','Area 1','Both areas'][n]??'Unknown';

function resourceFields(s:ResourceState):Fields{
  switch(s.id){
    case 'sharedRead':return {Handle:s.phase,'Reader count':1+Number(s.phase==='Open'),
      'File offset':s.phase==='Open'?s.offset:'—','Last chunk':s.chunk||'Empty',
      'End confirmed':flag(s.eof)};
    case 'reservation':return {Range:s.phase,'Page 0':pageState(s,0),'Page 1':pageState(s,1),
      'Committed bytes':s.committed.filter(Boolean).length*4096,
      'Page queried':s.page<0?'None':s.page,RegionSize:s.span?s.span*4096+' B':'—'};
    case 'settingRead':return {Key:s.phase,'Offered bytes':s.capacity||'—','Size returned':s.size||'—',
      'Buffer contents':s.data==='Undefined'?'Unknown':s.data};
    case 'streamEnd':return {Socket:s.phase,'Waiting bytes':s.phase==='Closed'?'—':sampleWord.length-s.received.length,
      'Last result':s.chunk||(s.received.length===sampleWord.length?'0 B':'—'),'Data consumed':s.received||'Empty','Consuming reads':s.reads};
  }
}

function flowFields(s:Flow):Fields{
  switch(s.id){
    case 'sharedRead':case 'reservation':case 'settingRead':case 'streamEnd':return resourceFields(s);
    case 'childRun':case 'workerRun':{
      const {spec,phase}=jobDetails(s);
      const child=s.id==='childRun';
      return {Job:spec?.name??'None',Status:phase,Elapsed:s.elapsed+' ms',
        [child?'Process handle':'Worker handle']:handle(s.handle),
        [child?'Primary thread handle':'Thread ID checked']:child?handle(s.primary):flag(s.checkedThread),
        ...(child?{}:{'Owner ID checked':flag(s.checkedOwner)}),
        'Last exit query':s.observed<0?'None':s.observed===259?'259 · STILL_ACTIVE':s.observed};
    }
    case 'folder':return {Search:s.phase,Pattern:['*.txt','Map.png','*.wav'][s.pattern]??'None',
      'Names copied':s.names.length,Results:list(s.names)};
    case 'response':return {Request:s.phase,'Bytes copied':s.received.length,'Last count':read(s.count),
      'Saved data':s.received||'Empty','Short read seen':flag(s.short)};
    case 'board':return {Clipboard:s.open?'Open':'Closed','Borrowed handle':flag(s.borrowed),
      'Lock count':s.locks,'Local copy':s.copied?'Atlas':'None'};
    case 'moduleData':return {Resource:['Palette','Swatches','Missing'][s.slot]??'None',
      'Measured size':s.size?size(s.size):'Unknown','Data loaded':flag(s.loaded),'Pointer ready':flag(s.pointer)};
    case 'viewLife':return {Instance:s.phase,HWND:s.phase==='Live'?'Live':'None',
      'Visible style':s.phase==='Live'?flag(s.visible):'—',
      Caption:s.phase==='Live'?viewTitles[s.title]??'—':'—',
      'Client size':s.phase==='Live'?s.width+' × '+s.height:'—'};
    case 'quit':return {Queue:s.code>=0&&!s.exited?'WM_QUIT':'Empty','Posted code':s.code<0?'None':s.code,
      'Peeked at quit':flag(s.observed),'Loop ended':flag(s.exited)};
    case 'clock':return {Clock:s.now+' ms',Due:s.due>=0?s.due+' ms':'Inactive',
      'Until due':s.due>=0?(s.due-s.now)+' ms':'—'};
    case 'power':return {'System requests':s.system,'Display requests':s.display,Handle:s.closed?'Closed':'Open'};
    case 'reports':return {'Service report':phase(s.phase),'Last observation':phase(s.observed),
      'Reports seen':[0,1,2].filter(n=>s.observations&(1<<n)).length};
    case 'settings':return {Key:s.closed?'Closed':'Open','Limits read':flag(s.measured),
      'Last index':s.item<0?'None':s.item,'Data capacity':s.item<0?'—':size(s.capacity)};
    case 'recordsHeld':return {Query:s.phase,'Events left':3-s.index,'Open slots':slots(s.slots),
      'Held handles':s.slots.filter(Boolean).length};
    case 'shapes':return {Operation:regionLabels[s.mode]??'None','Bounds read':flag(s.box),
      'Test point':s.point<0?'None':'('+(2+s.point*4)+', 3)',Inside:s.point<0?'—':flag(s.inside)};
    case 'coordinates':return {Space:s.local?'Client':'Screen',Point:s.local?'(45, 25)':'(145, 85)',
      'Last hit test':['Left · outside','Right · inside'][s.tile]??'None'};
    case 'startup':return {'Cleanups due':s.starts,'First version':s.first<0?'—':'2.'+s.first,
      'Last version':s.version<0?'—':'2.'+s.version};
    case 'properties':return {'Variant slot':s.key<0?'Available':'In use','Property result':resultTypes[s.key]??'None'};
    case 'processHandles':return {Status:s.phase,'Viewer handle':s.phase==='Open'?processRequests[0].handle:'None',
      'Queried ID':s.observed?processRequests[0].pid:'None'};
    case 'accounting':return {Workers:list(s.rows.map(n=>'T'+n)),'Recorded CPU':(s.rows.length*750)+' ms',
      'Job CPU':s.job<0?'Unknown':(s.job?1500:750)+' ms','Membership matches':s.job<0?'—':flag(s.matches)};
    case 'collection':return {Producer:s.complete?'Finished':'Open',Buffer:s.items||'Empty',
      'Object count':s.items.length,'Last batch':s.last||'Empty'};
  }
}

// Only modeled state belongs in a watch. Keep assessment flags and
// hidden solution criteria out of the values learners can inspect.
export function watchFields(id:Program['model'],s:Machine):Fields{
  if(s.flow)return flowFields(s.flow);
  switch(id){
    case 'cursor':return {'File offset':s.offset,'Bytes left':cardText.length-s.offset,
      'Last read':s.bytes||'Empty','Bytes returned':s.bytes.length};
    case 'events':return {'Manual reset':signal(s.manual),'Auto reset':signal(s.automatic)};
    case 'semaphore':return {'Permits available':s.permits,'Room to release':3-s.permits};
    case 'apartment':return {Apartment:s.mode,'Cleanups due':s.depth};
    case 'pen':return {'Pen X':s.pen.x,'Pen Y':s.pen.y,'Lines drawn':s.drawing.length};
    case 'records':return {'Unread records':records.length-s.queue,'Next record':records[s.queue]??'None',
      'Last batch':list(s.batch)};
    case 'capture':return {'Frames held':s.borrowed,'Packets left':captureSizes.length-s.packet,
      'Front packet':(captureSizes[s.packet]??0)+' frames'};
    case 'printing':return {Job:s.job,'Current page':s.sheet,'Pages closed':s.printed.length,Labels:list(s.printed)};
    case 'heap':return {'Block A':size(s.blockA),'Block B':size(s.blockB),'Live bytes':s.blockA+s.blockB};
    case 'critical':return {'Entry depth':s.nesting,'Peak depth':s.deepest,Owner:s.nesting?'Caller':'None'};
    case 'pages':return {'Committed pages':s.pages.filter(Boolean).length,
      'Pages 0 to 3':s.pages.map(value=>value?'Committed':'Reserved').join(' · '),
      'Query start':s.span?s.fromPage:'—','Query span':s.span?size(s.span*4096):'—'};
    case 'messages':return {Queue:s.posted,MSG:s.currentMessage,Handled:list(s.handled),Text:s.typed||'Empty'};
    case 'pipe':return {'Message count':s.pipe.length,Queue:list(s.pipe),'Last fragment':s.fragment||'Empty'};
    case 'slots':return {Slot:s.freed?'Released':'Allocated',Pointer:s.freed?'—':slotNames[s.slot]??'NULL'};
    case 'batches':return {'Rows left':3-s.row,'Held rows':s.held.filter(Boolean).length,Slots:slots(s.held)};
    case 'references':return {'Releases owed':Number(s.original)+s.views,
      'Original held':flag(s.original),'View references':s.views};
    case 'paint':return {'Update region':area(s.pending),'Drawing clip':area(s.clip),'Paint active':flag(!!s.clip)};
    case 'rate':return {Samples:s.sample,'Rate per second':s.rate||'Unknown'};
    case 'walk':return {Device:deviceLabel[s.deviceAt]??'None','Device number':s.deviceAt};
    case 'ownership':return {'Mutex 0 depth':s.locks[0]??0,'Mutex 1 depth':s.locks[1]??0,'Mutex 2 depth':s.locks[2]??0};
    case 'bounds':return {'Lower bound':s.low?5:'Unknown','Upper bound':s.high?7:'Unknown',
      'Last index':s.subscript<0?'None':s.subscript};
    case 'strings':return {'Units held':s.units,'Data bytes':s.units*2,Allocation:s.units?'Live':'None'};
    case 'indicator':return {Mode:s.progressMode,'Visible progress':s.progressMode==='Hidden'?'—':(25*s.parts)+'%'};
    case 'lines':return {Wrapping:wrapNames[s.wrapMode]??'—',
      'Measured width':s.measured?(wrapWidths[s.wrapMode]??0)+' DIPs':'Unknown',
      'Measured lines':s.measured?(wrapLines[s.wrapMode]?.length??0):'Unknown'};
    default:throw Error('Missing state for '+id);
  }
}

// Position counts completed transitions. Zero is before the first call.
// A stop at n is immediately before call n. Continue skips the current
// stop and cannot enter the unreachable suffix of a halted program.
export function stopAfter(position:number,count:number,stops:readonly number[]){
  let end=count;
  for(const stop of stops)if(stop>position&&stop<end&&Number.isInteger(stop))end=stop;
  return end;
}

export function watchPath(program:Program,run:Run){
  const first=run.timeline[0];
  if(!first)throw Error('A recognized program needs a first frame.');
  const states=[first.before,...run.timeline.map(frame=>frame.after)];
  const values=states.map(s=>watchFields(program.model,s));
  const names=Object.keys(values[0]??{});
  const fields=names.map(name=>{
    const steps=values.map(row=>String(row[name]));
    const changes=steps.flatMap((v,i)=>i>0&&v!==steps[i-1]?[i]:[]);
    return {name,steps,changes};
  });
  return {initial:first.before,fields};
}
