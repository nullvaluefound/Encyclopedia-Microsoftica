import type {Instruction,Program} from '../content/catalog-schema.ts';
import {processRequests} from './viewer-data.ts';
import {advanceResource,beginResource,type ResourceState} from './resources.ts';
import {advanceJob,beginJob,type JobState} from './jobs.ts';
import type {ProgramFrame} from './program.ts';

// Each lab has a separate state, and every transition returns a fresh snapshot.
// These routines receive only validated operation tags and bounded integers.
export const viewTitles=['Untitled','Field notes','Atlas'] as const;
export const viewWidths=[320,640,180] as const;
export const viewHeights=[180,360,480] as const;
export type Flow=JobState|ResourceState
  | {id:'viewLife';phase:'New'|'Registered'|'Live'|'Destroyed'|'Released';visible:boolean;title:number;width:number;height:number;checked:boolean;measured:boolean;read:boolean;finished:boolean}
  | {id:'folder';pattern:number;names:string[];phase:'New'|'Open'|'Missing'|'End'|'Checked'|'Closed'}
  | {id:'response';phase:'Sent'|'Body'|'End'|'Closed';received:string;queried:boolean;short:boolean;count:number}
  | {id:'board';open:boolean;borrowed:boolean;locks:number;copied:boolean;verified:boolean}
  | {id:'moduleData';slot:number;size:number;loaded:boolean;pointer:boolean;measuredFirst:boolean}
  | {id:'quit';code:number;emptyCheck:boolean;observed:boolean;exited:boolean}
  | {id:'clock';now:number;due:number;stage:number}
  | {id:'power';system:number;display:number;stage:number;closed:boolean}
  | {id:'reports';phase:number;observed:number;observations:number}
  | {id:'settings';item:number;capacity:number;measured:boolean;stage:number;closed:boolean}
  | {id:'recordsHeld';index:number;slots:string[];pairs:boolean;phase:'Open'|'End'|'Checked'|'Closed'}
  | {id:'shapes';mode:number;box:boolean;point:number;inside:boolean;stage:number}
  | {id:'coordinates';local:boolean;left:boolean;right:boolean;tile:number}
  | {id:'startup';starts:number;first:number;version:number;stage:number}
  | {id:'properties';key:number;stage:number}
  | {id:'processHandles';phase:'New'|'Invalid'|'Denied'|'Open'|'Closed';compared:boolean;observed:boolean}
  | {id:'accounting';rows:number[];job:number;matches:boolean}
  | {id:'collection';items:string;last:string;complete:boolean;stage:number};

export function beginFlow(id:Program['model']):Flow|null{
  switch(id){
    case 'sharedRead':case 'reservation':case 'settingRead':case 'streamEnd':return beginResource(id);
    case 'childRun':case 'workerRun':return beginJob(id);
    case 'folder':return {id,pattern:-1,names:[],phase:'New'};
    case 'response':return {id,phase:'Sent',received:'',queried:false,short:false,count:-1};
    case 'board':return {id,open:false,borrowed:false,locks:0,copied:false,verified:false};
    case 'moduleData':return {id,slot:-1,size:0,loaded:false,pointer:false,measuredFirst:false};
    case 'quit':return {id,code:-1,emptyCheck:false,observed:false,exited:false};
    case 'clock':return {id,now:0,due:-1,stage:0};
    case 'power':return {id,system:0,display:0,stage:0,closed:false};
    case 'reports':return {id,phase:-1,observed:-1,observations:0};
    case 'settings':return {id,item:-1,capacity:0,measured:false,stage:0,closed:false};
    case 'recordsHeld':return {id,index:0,slots:[],pairs:true,phase:'Open'};
    case 'shapes':return {id,mode:-1,box:false,point:-1,inside:false,stage:0};
    case 'coordinates':return {id,local:false,left:false,right:false,tile:-1};
    case 'startup':return {id,starts:0,first:-1,version:-1,stage:0};
    case 'properties':return {id,key:-1,stage:0};
    case 'viewLife':return {id,phase:'New',visible:false,title:0,width:0,height:0,checked:false,measured:false,read:false,finished:false};
    case 'processHandles':return {id,phase:'New',compared:false,observed:false};
    case 'accounting':return {id,rows:[],job:-1,matches:false};
    case 'collection':return {id,items:'AB',last:'',complete:false,stage:0};
    default:return null;
  }
}

type Transition={state:Flow;answer:string;note:string;kind:ProgramFrame['kind'];won:boolean};
function report(state:Flow,answer:string,note:string,won=false,kind:Transition['kind']='success'):Transition{
  return {state,answer,note,kind,won};
}
function halt(state:Flow,note:string):Transition{
  return {state,answer:'Sequence stopped',note,kind:'stopped',won:false};
}
export const responseBytes='NOTEBOOK';
export const reportLabels=['Pending · 1 · 3000 ms','Pending · 2 · 1000 ms','Running · 0 · 0 ms'] as const;
export const resultTypes=['VT_UI8 · 1,536 bytes','VT_LPWSTR · Field notes','VT_EMPTY · absent'] as const;
export const regionLabels=['Union','Overlap','Exclusive OR'] as const;
export const folderItems=['Part10.txt','Part2.txt','Notes.txt'] as const;

export function advanceFlow(s:Flow,{op,args}:Instruction,previous:Instruction|undefined):Transition{
  const [n=0,m=0]=args;
  switch(s.id){
    case 'sharedRead':case 'reservation':case 'settingRead':case 'streamEnd':return advanceResource(s,{op,args});
    case 'childRun':case 'workerRun':return advanceJob(s,{op,args});
    case 'folder':{
      if(op==='fileFirst'){
        if(s.phase!=='New')return halt(s,'This viewer has one search slot. Restore the starter to try a different pattern.');
        if(n===2)return report({...s,pattern:n,phase:'Missing'},'INVALID_HANDLE_VALUE','Nothing matched *.wav. Check the error now. No search handle needs closing.',false,'refused');
        const name=n===0?folderItems[0]:'Map.png';
        return report({...s,pattern:n,names:[name],phase:'Open'},'Handle · '+name,'The initial lookup also supplied a name. Keep this copy before the next call.');
      }
      if(op==='fileNext'){
        if(s.phase!=='Open')return halt(s,'Continue only an open search that has not already reached its end.');
        const name=s.pattern===0?folderItems[s.names.length]:undefined;
        if(!name)return report({...s,phase:'End'},'FALSE · no record','Do not reuse the output buffer as a new match. Check the thread error immediately.',false,'partial');
        return report({...s,names:[...s.names,name]},'TRUE · '+name,'The viewer saves this record. The next match can arrive in a different order on a different file system.');
      }
      if(op==='fileError'){
        if(s.phase==='Missing'&&previous?.op==='fileFirst')return report(s,'ERROR_FILE_NOT_FOUND','This pattern did not yield a first match. There is no valid search handle.');
        if(s.phase!=='End'||previous?.op!=='fileNext')return halt(s,'Check only immediately after a failed first or next call in this exercise.');
        return report({...s,phase:'Checked'},'ERROR_NO_MORE_FILES','The viewer has seen the complete set. It still needs to release the search handle.');
      }
      if(op==='fileEnd'){
        if(s.phase!=='Open'&&s.phase!=='End'&&s.phase!=='Checked')return halt(s,'There is no live search handle to close.');
        return report({...s,phase:'Closed'},'TRUE · search released','The copied names remain valid. The search handle can no longer be used.',s.phase==='Checked'&&s.names.length===3);
      }
      break;
    }
    case 'response':{
      if(s.phase==='Closed')return halt(s,'The request was closed. No further calls on that handle are valid.');
      if(op==='endReply')return report({...s,phase:'Closed'},'TRUE · request closed',
        s.phase==='End'?'The viewer kept its own copy of the received bytes.':'The request closed before the reader confirmed the end of the body.',
        s.phase==='End'&&s.short&&s.queried);
      if(op==='receiveReply'){
        if(s.phase!=='Sent')return halt(s,'Headers were already received for this request. Continue with its body.');
        return report({...s,phase:'Body'},'TRUE · headers ready','The request can now supply response data. No body bytes have been copied yet.');
      }
      if(s.phase==='Sent')return halt(s,'Receive the response before asking for its body.');
      const start=s.received.length;
      const end=start<3?3:responseBytes.length;
      if(op==='readyBytes')return report({...s,queried:s.queried||start===0},'TRUE · '+(end-start)+' bytes ready',
        'This count concerns immediate availability. The viewer checks for completion using a read.');
      if(op==='readReply'){
        const part=responseBytes.slice(start,start+n).slice(0,end-start);
        const count=part.length;
        if(!count)return report({...s,phase:'End',count},'TRUE · 0 bytes','A successful zero-byte read for a positive request confirms the end of this synchronous response.');
        return report({...s,count,received:s.received+part,short:s.short||count<n},'TRUE · '+count+' bytes · '+part,
          count<n?'A short positive read still supplied data. Keep just these bytes and continue.':'All requested bytes arrived. Another read can tell the viewer whether more remain.',false,count<n?'partial':'success');
      }
      break;
    }
    case 'board':{
      if(op==='beginClip'){
        if(s.open)return halt(s,'This reader already has the clipboard open. Finish that session first.');
        return report({...s,open:true,copied:false,verified:false},'TRUE · open','The example reader may request an available format. This gives it no ownership of the data.');
      }
      if(!s.open)return halt(s,'Open the clipboard first. A handle from an earlier session must no longer be used.');
      if(op==='borrowClip'){
        if(s.locks)return halt(s,'Release existing locks before replacing the viewer’s borrowed handle.');
        if(n===1)return report({...s,borrowed:false,verified:false},'NULL · no file list','The prepared clipboard contains text. Try the text format or close this session.',false,'refused');
        return report({...s,borrowed:true,verified:false},'HGLOBAL · Unicode text','The clipboard owns the returned handle. The reader may lock it to copy the sample.');
      }
      if(op==='finishClip'){
        if(s.locks)return halt(s,'This reader must balance every lock before closing the clipboard.');
        return report({...s,open:false,borrowed:false},'TRUE · closed',s.copied?'The local copy remains available. The borrowed handle is no longer usable.':'The reader ended access without taking a copy.',s.verified&&s.copied);
      }
      if(!s.borrowed)return halt(s,'Request the available Unicode text before working with its memory.');
      if(op==='holdClip')return report({...s,locks:s.locks+1,copied:true,verified:false},'Pointer · '+(s.copied?'copy retained':'Atlas copied'),
        'Locking returns a pointer and increments the count. The viewer validates and copies the teaching sample while locked.');
      if(op==='dropClip'){
        if(!s.locks)return halt(s,'No successful lock remains to release.');
        return report({...s,locks:s.locks-1},s.locks===1?'FALSE · inspect last error':'TRUE · still locked',
          s.locks===1?'A zero result needs a last-error check to distinguish final release from failure.':'Another successful lock still has to be balanced.');
      }
      if(op==='checkClip'){
        if(previous?.op!=='dropClip'||s.locks)return halt(s,'Inspect the last error immediately after the final unlock returned zero.');
        return report({...s,verified:true},'NO_ERROR','The last lock was released successfully. The clipboard can now be closed.');
      }
      break;
    }
    case 'moduleData':{
      if(op==='lookupRes'){
        const reset={...s,slot:n,size:0,loaded:false,pointer:false,measuredFirst:false};
        if(n===2)return report(reset,'NULL · no entry','RCDATA 103 is absent. Choose a different name before using a resource handle.',false,'refused');
        return report(reset,'HRSRC · '+(n===0?'Palette':'Swatches'),'Use this information handle for size and load operations. The viewer resets any previous selection.');
      }
      if(s.slot<0||s.slot===2)return halt(s,'A successful resource lookup must supply the information handle first.');
      if(op==='sizeRes'){
        const size=s.slot===0?12:6;
        return report({...s,size,measuredFirst:s.measuredFirst||!s.loaded},size+' bytes · '+size/3+' triples','Measure using the current information handle. SizeofResource gives the number of bytes.');
      }
      if(op==='loadRes')return report({...s,loaded:true,pointer:false},'Data handle ready','LockResource accepts this data handle. There is no separate allocation to free.');
      if(op==='viewRes'){
        if(!s.loaded)return halt(s,'Use LoadResource to get a data handle. The information handle cannot take its place.');
        return report({...s,pointer:true},'Pointer · '+(s.size?s.size/3+' RGB triples':'size unknown'),
          s.size?'The pointer remains valid while the module stays loaded. No unlock is required.':'The viewer needs the byte count before interpreting this memory.',s.size===12&&s.measuredFirst);
      }
      break;
    }
    case 'quit':{
      if(s.exited)return halt(s,'The message loop already returned. The example has no further UI work.');
      if(op==='peekLoop'){
        if(s.code<0)return report({...s,emptyCheck:true},'FALSE · empty queue','No matching message is available. Peeking returns without waiting.');
        return report({...s,observed:true},'TRUE · WM_QUIT · '+s.code,'PM_NOREMOVE left the quit request in the queue. The loop can retrieve it next.');
      }
      if(op==='askExit'){
        if(s.code>=0)return halt(s,'The example accepts one exit request. Retrieve the pending indication.');
        return report({...s,code:n},'Posted · exit '+n,'Posting signals an intent to leave. It has no return value. The loop is still running.');
      }
      if(op==='readLoop'){
        if(s.code<0)return halt(s,'GetMessageW would wait here because the queue is empty and no message is due.');
        return report({...s,exited:true},'0 · WM_QUIT · wParam '+s.code,'Zero identifies WM_QUIT. The sample returns the code in wParam without dispatching the message.',s.code===7&&s.emptyCheck&&s.observed);
      }
      break;
    }
    case 'clock':{
      if(op==='startClock'){
        const due=s.now+n;
        return report({...s,due,stage:n===6?(s.stage===3?4:1):0},'TRUE · due at '+due+' ms',
          'The relative due time is '+(-n*10000)+' units of 100 ns. A zero period sets up a one-shot timer.');
      }
      if(op==='stopClock'){
        if(s.due<0)return halt(s,'This exercise cancels an active deadline. Arm a timer first.');
        return report({...s,due:-1,stage:s.stage===4?5:0},'TRUE · cancelled','The pending deadline was removed. The timer was unsignaled and it stays that way.');
      }
      if(op==='waitClock'){
        if(s.due>=0&&s.now+n>=s.due){
          return report({...s,now:s.due,due:-1,stage:s.stage===2?3:0},'WAIT_OBJECT_0 · '+(s.due-s.now)+' ms waited',
            'The signal arrived within the wait budget. The synchronization timer returned to its unsignaled state.');
        }
        const stage=s.stage===1&&n===2?2:0;
        return report({...s,now:s.now+n,stage},'WAIT_TIMEOUT · '+n+' ms waited',s.due<0?
          'No signal was scheduled during this wait.':(s.due-s.now-n)+' ms remain before the signal. The first wait did not cancel the timer.',
          s.stage===5&&n===6,'timeout');
      }
      break;
    }
    case 'power':{
      if(s.closed)return halt(s,'The request handle is closed. The example cannot use it again.');
      if(op==='closePower'){
        if(s.system||s.display)return halt(s,'This exercise asks both tasks to balance their requests before releasing the handle.');
        return report({...s,closed:true},'TRUE · handle closed','The two request types are balanced and the object handle has been released.',s.stage===2);
      }
      if(op==='claimPower'||op==='dropPower'){
        const add=op==='claimPower';
        if(!add&&!(n?s.display:s.system))return halt(s,'Only clear an outstanding request. The selected count is already zero.');
        const delta=add?1:-1;
        const system=s.system+(n?0:delta);
        const display=s.display+(n?delta:0);
        const stage=system===2&&display===1?1:s.stage===1&&n===1&&!add?2:s.stage===2&&!n&&!add?2:0;
        return report({...s,system,display,stage},'TRUE · '+(n?'display '+display:'system '+system),
          !system&&display?'The display count alone does not keep the system awake. Track both request types.':
          'This call changed just one counter. The viewer follows these counts independently of machine policy.');
      }
      break;
    }
    case 'reports':{
      if(op==='sendStatus'){
        if(n!==s.phase+1)return halt(s,'The prepared service completes its phases in order. Report only the next phase, once.');
        return report({...s,phase:n},'TRUE · '+reportLabels[n],n===2?
          'Initialization finished. The running report has a zero checkpoint and a zero wait hint.':
          'The service completed a startup phase. The new checkpoint represents progress and the wait hint estimates remaining work.');
      }
      if(op==='seeStatus'){
        const observations=s.observations|(s.phase<0?0:1<<s.phase);
        return report({...s,observed:s.phase,observations},s.phase<0?'Pending · initial state':reportLabels[s.phase]??'Pending',
          'The observer reads the latest report held by the manager. A query cannot advance the service through startup.',observations===7);
      }
      break;
    }
    case 'settings':{
      if(s.closed)return halt(s,'The key is closed. Restore the starter to inspect the original snapshot.');
      if(op==='keyInfo')return report({...s,measured:true},'2 values · 9 chars · 10 B','The longest name needs an extra character for the terminator. The largest data length is already in bytes.');
      if(op==='keyEnd')return report({...s,closed:true},'ERROR_SUCCESS · closed','The reader released the key. The underlying values remain in the snapshot.',s.stage===4);
      if(op==='valueAt'){
        const item={...s,item:n,capacity:m};
        if(n===2)return report({...item,stage:s.stage>=3?4:0},'ERROR_NO_MORE_ITEMS','There is no value at this index in the fixed snapshot.',false,'partial');
        const need=n===0?10:4;
        if(m<need)return report({...item,stage:n===0&&s.measured?1:s.stage===2&&n===1?2:0},
          'ERROR_MORE_DATA · '+need+' B needed','Do not interpret the data buffer. Restore both capacities and retry this index with enough bytes.',false,'partial');
        const stage=n===0&&s.stage===1?2:n===1&&s.stage===2?3:0;
        return report({...item,stage},n===0?'Mode · 4 chars · 10 B':'FontScale · 9 chars · 4 B',
          'The name count excludes its terminator. The separate data count describes the returned payload. Restore capacities for the next index.');
      }
      break;
    }
    case 'recordsHeld':{
      if(s.phase==='Closed')return halt(s,'The query is closed. Its event handles can no longer be used.');
      if(op==='endQuery')return report({...s,slots:[],phase:'Closed'},'TRUE · query released',
        s.slots.join('')?'Closing the parent also closes outstanding event handles. This exercise asks you to release each one explicitly.':
          'The viewer finished with the query and has no live event handles.',s.phase==='Checked'&&s.pairs);
      if(op==='takeEvents'){
        if(s.slots.join(''))return halt(s,'Close the filled array positions before this viewer reuses them for another batch.');
        if(s.phase!=='Open')return halt(s,'This snapshot is exhausted. Check the error and close the query.');
        const slots=['A','B','C'].slice(s.index,s.index+n);
        const pairs=s.pairs&&n===2;
        if(!slots.length)return report({...s,slots,pairs,phase:'End'},'FALSE · no batch','Ask immediately for the thread error to distinguish completion from other causes.',false,'partial');
        return report({...s,index:s.index+slots.length,slots,pairs},'TRUE · '+slots.length+' returned · '+slots.join(', '),
          slots.length<n?'This batch is short. Only the returned positions contain live handles.':'Release each event after inspection. Its handle is separate from the query.',false,slots.length<n?'partial':'success');
      }
      if(op==='closeEvent'){
        if(!s.slots[n])return halt(s,'Only a filled slot that still holds a live event can be closed.');
        const slots=s.slots.slice();
        slots[n]='';
        return report({...s,slots},'TRUE · '+s.slots[n]+' closed','The handle in slot '+n+' is no longer usable. Each successful close releases one event.');
      }
      if(op==='eventError'){
        if(s.phase!=='End'||previous?.op!=='takeEvents')return halt(s,'Check the error immediately after the unsuccessful event request.');
        return report({...s,phase:'Checked'},'ERROR_NO_MORE_ITEMS','The fixed query has ended. Close the query handle separately.');
      }
      break;
    }
    case 'shapes':{
      if(op==='mixShape'){
        const stage=n===0?1:n===2&&s.stage===3?4:0;
        return report({...s,mode:n,box:false,point:-1,inside:false,stage},n===1?'SIMPLEREGION':'COMPLEXREGION',
          n===1?'The overlap is a single rectangle.':n===0?'The union keeps every point covered by A or B.':'Exclusive OR removes the shared area from the result.');
      }
      if(s.mode<0)return halt(s,'Choose a combination to populate the destination region first.');
      if(op==='shapeBounds'){
        const stage=s.stage===1?2:s.stage===4?5:s.stage;
        return report({...s,box:true,stage},s.mode===1?'SIMPLEREGION · 4 × 4':'COMPLEXREGION · 12 × 8',
          'The smallest enclosing rectangle can include points that the actual region excludes.');
      }
      if(op==='hitShape'){
        const inside=s.mode===0||(s.mode===1)===(n===1);
        const stage=n===1&&s.stage===2?3:s.stage;
        return report({...s,point:n,inside,stage},(inside?'TRUE':'FALSE')+' · ('+(2+4*n)+', 3)',
          n===1?'The point belongs to both original rectangles. Only exclusive OR drops it.':
          'This point lies in one source only. Intersection excludes it.',s.stage===5&&n===1&&!inside);
      }
      break;
    }
    case 'coordinates':{
      if(op==='toLocal'){
        if(s.local)return halt(s,'The saved point is already local. The viewer protects it from a second subtraction.');
        return report({...s,local:true,left:false,right:false,tile:-1},'TRUE · (45, 25)','The client origin is (100, 60). Subtract it from (145, 85) to get the local point.');
      }
      if(!s.local)return halt(s,'Convert the point into client coordinates before using these local tiles or converting back.');
      if(op==='tileHit')return report({...s,tile:n,left:s.left||!n,right:s.right||!!n&&s.left},n?'TRUE · right tile':'FALSE · left tile',
        n?'The second tile includes its left boundary at x = 45.':'The first tile excludes its right boundary at x = 45.');
      if(op==='toDesktop')return report({...s,local:false,tile:-1},'TRUE · (145, 85)','Adding the origin restores the original point. Both conversions updated the same structure.',s.left&&s.right);
      break;
    }
    case 'startup':{
      if(op==='openWinsock'){
        const stage=!s.starts&&n===0?1:s.stage===1&&n===2?2:0;
        return report({...s,starts:s.starts+1,first:s.starts?s.first:n,version:n,stage},'0 · negotiated 2.'+n+' · ceiling 2.2',
          'This start succeeded. A corresponding cleanup is due even if the caller decides against using the negotiated version.');
      }
      if(op==='closeWinsock'){
        if(!s.starts)return halt(s,'There is no unmatched successful initialization. Stop before an extra cleanup.');
        const starts=s.starts-1;
        return report({...s,starts,stage:s.stage===2&&starts===1?3:0},'0 · '+starts+' owed',
          starts?'The usage count fell. Other successful initializations still need cleanup.':'The final cleanup releases the remaining state in this sample.',s.stage===3&&!starts);
      }
      break;
    }
    case 'properties':{
      if(op==='readProperty'){
        if(s.key>=0)return halt(s,'Clear the previous output before reusing this viewer’s single variant slot.');
        const stage=n===1?1:n===2&&s.stage===2?3:n===0&&s.stage===4?5:0;
        return report({...s,key:n,stage},'S_OK · '+resultTypes[n],n===2?
          'The key is absent. The call succeeded and set the type to VT_EMPTY.':'Interpret the contents using the returned type, then clear the structure before reusing it.');
      }
      if(op==='clearProperty'){
        const stage=s.key>=0?s.stage+1:s.stage;
        return report({...s,key:-1,stage},'S_OK · VT_EMPTY',s.key<0?'The slot was already initialized and empty.':
          'The variant is cleared and ready for another read. This cleanup does not delete a property.',stage===6);
      }
      break;
    }
    case 'viewLife':{
      const ready=s.phase==='Live';
      if(s.phase==='Released')return halt(s,'This lesson has released its class. Start a new run to create a fresh instance.');
      if(op==='registerView'){
        if(s.phase!=='New')return halt(s,'The sample class is already registered. Reuse its name until you unregister it.');
        return report({...s,phase:'Registered'},'ATOM · class registered',
          'The class record supplies the procedure and name. Registering it does not allocate an HWND.');
      }
      if(op==='releaseView'){
        if(ready)return report(s,'FALSE · instance still alive',
          'Destroy the instance before unregistering its class. The failed request leaves both in place.',false,'refused');
        if(s.phase==='New')return report(s,'FALSE · class not found','Register the sample class before trying to release it.',false,'refused');
        return report({...s,phase:'Released'},'TRUE · class released',
          'No instance uses the class now. The class name is available again.',s.phase==='Destroyed'&&s.finished);
      }
      if(op==='newView'){
        if(s.phase==='New')return report(s,'NULL · unknown class',
          'The prepared class name is local to this example. Register it before creating an instance.',false,'refused');
        if(s.phase!=='Registered')return halt(s,'The example allows just one creation per run. A second creation would reuse the only handle slot.');
        const width=viewWidths[n],height=viewHeights[m];
        if(!width||!height)return halt(s,'Choose an available width and height.');
        return report({...s,phase:'Live',width,height},'HWND · hidden',
          'The procedure accepted the creation messages. The class describes the behavior. The returned handle identifies this instance. WS_VISIBLE is absent.');
      }
      if(!ready)return halt(s,s.phase==='Destroyed'?'The HWND has expired. Unregister the class without using that handle again.':
        'The example needs a live HWND here. Register the class and call CreateWindowExW first.');
      const matches=s.title===2&&s.width===640&&s.height===360&&s.visible;
      if(op==='renameView'){
        const caption=viewTitles[n];
        if(!caption)return halt(s,'Choose a caption from the sample titles.');
        return report({...s,title:n,checked:s.checked&&n===s.title,measured:s.measured&&n===s.title},
          'TRUE · '+caption,'WM_SETTEXT reached the procedure in this application. The call sets the title and leaves the client dimensions alone.');
      }
      if(op==='showView'){
        const visible=n===1;
        return report({...s,visible,checked:s.checked&&visible,measured:s.measured&&visible},
          (s.visible?'Nonzero · was visible':'0 · was hidden')+(visible?' → visible':' → hidden'),
          'ShowWindow reports the earlier state. '+(visible?'SW_SHOWNORMAL shows this instance.':'SW_HIDE hides it without destroying the handle.')+
          ' Use IsWindowVisible to check the new state.');
      }
      if(op==='checkView'){
        return report({...s,checked:matches},s.visible?'Nonzero · visible style':'0 · hidden style',
          'The check reads the visibility style. Other windows may cover the entire client area.');
      }
      if(op==='measureView'){
        return report({...s,measured:matches,read:true},'TRUE · (0, 0) to ('+s.width+', '+s.height+')',
          'The right and bottom edges are exclusive. The final client pixel is ('+(s.width-1)+', '+(s.height-1)+'). The frame and caption are outside this area.');
      }
      if(op==='destroyView'){
        return report({...s,phase:'Destroyed',visible:false,finished:matches&&s.checked&&s.measured},
          'TRUE · HWND released','The creating thread destroys its instance. WM_DESTROY and WM_NCDESTROY reach the procedure. The class remains registered.');
      }
      break;
    }
    case 'processHandles':{
      const viewer=processRequests[0];
      if(op==='openViewer'){
        if(s.phase==='Open')return halt(s,'Overwriting h would lose your only reference. Close the open handle first.');
        const request=processRequests[n];
        if(!request)return halt(s,'Choose a target from the three prepared slots.');
        if(!request.handle)return report({...s,phase:n===2?'Denied':'Invalid',observed:false,compared:false},
          'NULL · '+request.code+' ('+request.error+')',
          n===2?'The helper is live but its policy denies this right. The viewer saved error 5 and has nothing to close.':
            'The idle ID is invalid for this call. The viewer saved error 87 and has nothing to close.',false,'refused');
        return report({...s,phase:'Open',compared:s.phase==='Denied',observed:false},request.handle+' · '+request.target,
          'The viewer can query itself. This is a real handle in the example. Use it before closing it once.');
      }
      if(op==='readViewerPid'||op==='closeViewer'){
        if(s.phase!=='Open')return halt(s,s.phase==='Closed'?'That handle has already been closed. Stop before using it again.':
          'There is no owned handle. Open the viewer successfully before trying to read or close h.');
        if(op==='readViewerPid')return report({...s,observed:true},''+viewer.pid,
          'The ID matches the viewer. The query used the open handle and left ownership with the caller.');
        return report({...s,phase:'Closed'},'TRUE · '+viewer.handle+' closed',
          s.observed?'The viewer keeps running. You can still see ID '+viewer.pid+' in the example, but the handle is no longer valid.':
            'The viewer keeps running. You closed the handle before asking for the ID. Try moving GetProcessId before CloseHandle.',
          s.compared&&s.observed);
      }
      break;
    }
    case 'accounting':{
      if(op==='timeWorker'){
        const rows=[n];
        for(const existing of s.rows)if(existing!==n&&rows.length<2)rows.push(existing);
        return report({...s,rows,job:-1,matches:false},'T'+n+' · 650 user + 100 kernel',
          'The recorded durations total 750 ms. Duplicate readings of this worker replace its earlier row.');
      }
      if(op==='timeJob'){
        const matches=n===0?s.rows.length===1&&s.rows[0]===2:s.rows.includes(0)&&s.rows.includes(1);
        return report({...s,job:n,matches},n===0?'750 ms CPU · 1,000 ms wall':'1,500 ms CPU · 1,000 ms wall',
          !matches?'Check worker membership. Matching amounts alone cannot establish that the rows belong to this job.':
          n===0?'T2 accounts for the entire single-worker job.':'The two workers contribute 1,300 ms of user work and 200 ms of kernel work during one second.',n===1&&matches);
      }
      break;
    }
    case 'collection':{
      if(op==='drainObjects'){
        const stage=s.items==='AB'&&!s.stage?1:s.stage===3&&s.items==='C'?4:s.stage===4&&!s.items?5:0;
        return report({...s,items:'',last:s.items,stage},s.items?'Copied · '+s.items.split('').join(', '):'Empty collection',
          !s.complete?'The buffer is now empty but it still accepts new objects.':'The producer has finished. The collection can still return already buffered items.',stage===5);
      }
      if(op==='pushObject'){
        if(s.complete)return halt(s,'Complete ended insertions. A subsequent insertion would raise InvalidOperationException.');
        const item='ABC'[n]??'';
        return report({...s,items:s.items+item,stage:s.stage===1&&n===2?2:0},'Added '+item,
          'The producer appends to the live collection. Earlier returned batches retain their contents.');
      }
      if(op==='finishObjects'){
        if(s.complete)return halt(s,'The example producer has already completed insertions.');
        return report({...s,complete:true,stage:s.stage===2?3:0},'Insertions complete','The producer has finished. Complete does not consume the remaining objects.');
      }
      break;
    }
  }
  return halt(s,'This call does not belong to the selected exercise.');
}
