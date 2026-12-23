import type { Slice } from './catalog.ts';
import { labLanguages, type Operation, type Program, type WindowsCatalog } from './catalog-schema.ts';
import { listing, readProgram, runProgram, statement } from '../simulation/program.ts';

// Associate each goal with its teaching example. Other chapters can use
// the same API on a different component, or share the same component.
const examples:Record<Program['model'],[string,string]>={
  sharedRead:['createfilew','CreateFileW'],
  reservation:['allocate','VirtualAlloc'],
  settingRead:['reg-api','RegGetValueW'],
  streamEnd:['receive-bytes','recv'],
  folder:['fd-next','FindNextFileW'],
  response:['wh-read','WinHttpReadData'],
  board:['format-query','IsClipboardFormatAvailable'],
  moduleData:['ex-res-size','SizeofResource'],
  quit:['wm-post-quit','PostQuitMessage'],
  clock:['timer-set','SetWaitableTimer'],
  power:['clear-power','PowerClearRequest'],
  reports:['svc-report','SetServiceStatus'],
  settings:['reg-enum','RegEnumValueW'],
  recordsHeld:['event-next','EvtNext'],
  shapes:['rg-join','CombineRgn'],
  coordinates:['screen-client','ScreenToClient'],
  startup:['ws-start','WSAStartup'],
  properties:['shell-value','GetValue'],
  childRun:['exit-api','GetExitCodeProcess'],
  workerRun:['sc-owner','GetProcessIdOfThread'],
  viewLife:['client-rect','GetClientRect'],
  processHandles:['open-viewer','OpenProcess'],
  accounting:['sc-times','GetProcessTimes'],
  collection:['ps-read-all','ReadAll'],
  walk:['cm-next','CM_Get_Sibling'],
  ownership:['mutex-release','ReleaseMutex'],
  bounds:['array-get','SafeArrayGetElement'],
  strings:['bstr-read','SysStringLen'],
  indicator:['progress-value','SetProgressValue'],
  lines:['dw-wrapping','SetWordWrapping'],
  pipe:['file-read','ReadFile'],
  slots:['tls-get','TlsGetValue'],
  batches:['wb-next','Next'],
  references:['query-interface','QueryInterface'],
  paint:['dirty-bounds','GetUpdateRect'],
  rate:['pdh-display','PdhGetFormattedCounterValue'],
  cursor:['win32','ReadFile'],events:['wait','WaitForSingleObject'],
  semaphore:['release','ReleaseSemaphore'],apartment:['com','CoInitializeEx'],
  pen:['text-extent','GetTextExtentPoint32W'],records:['console-read','ReadConsoleInputW'],
  capture:['next-packet','GetNextPacketSize'],printing:['begin-print','StartDocW'],
  heap:['heap-size','HeapSize'],critical:['try-enter','TryEnterCriticalSection'],
  pages:['query-page','VirtualQuery'],messages:['key-translate','TranslateMessage'],
};

// Keep each operation tied to the machine, API, map node and domain that implement it.
const definitions:Record<Operation,[Program['model'],string,string,[number,number][]]>={
  openBook:['sharedRead','CreateFileW','createfilew',[[0,1]]],
  readBook:['sharedRead','ReadFile','file-read',[[1,5]]],
  closeBook:['sharedRead','CloseHandle','application',[]],
  reservePair:['reservation','VirtualAlloc','allocate',[]],
  commitOne:['reservation','VirtualAlloc','commit',[[0,1]]],
  inspectPage:['reservation','VirtualQuery','query-page',[[0,1]]],
  dropOne:['reservation','VirtualFree','pages',[[0,1]]],
  releasePair:['reservation','VirtualFree','address-space',[]],
  openSetting:['settingRead','RegOpenKeyExW','regkey',[]],
  sizeSetting:['settingRead','RegGetValueW','regbuffer',[]],
  readSetting:['settingRead','RegGetValueW','reg-api',[[1,4]]],
  closeSetting:['settingRead','RegCloseKey','regkey',[]],
  receiveWord:['streamEnd','recv','receive-bytes',[[1,4],[0,1]]],
  endStream:['streamEnd','closesocket','endpoint',[]],
  startChild:['childRun','CreateProcessW','process-info',[[0,1]]],
  closePrimary:['childRun','CloseHandle','thread',[]],
  waitChild:['childRun','WaitForSingleObject','wait',[[0,12]]],
  statusChild:['childRun','GetExitCodeProcess','exit-api',[]],
  closeChild:['childRun','CloseHandle','process-object',[]],
  startWorker:['workerRun','CreateThread','thread',[[0,1]]],
  idWorker:['workerRun','GetThreadId','sc-tid',[]],
  ownerWorker:['workerRun','GetProcessIdOfThread','sc-owner',[]],
  waitWorker:['workerRun','WaitForSingleObject','object-handle',[[0,12]]],
  statusWorker:['workerRun','GetExitCodeThread','thread',[]],
  closeWorker:['workerRun','CloseHandle','sc-thread',[]],
  registerView:['viewLife','RegisterClassExW','winclass',[]],
  newView:['viewLife','CreateWindowExW','new-window',[[0,2],[0,2]]],
  renameView:['viewLife','SetWindowTextW','wndproc',[[0,2]]],
  showView:['viewLife','ShowWindow','hwnd',[[0,1]]],
  checkView:['viewLife','IsWindowVisible','hwnd',[]],
  measureView:['viewLife','GetClientRect','client-rect',[]],
  destroyView:['viewLife','DestroyWindow','hwnd',[]],
  releaseView:['viewLife','UnregisterClassW','winclass',[]],
  fileFirst:['folder','FindFirstFileW','fd-first',[[0,2]]],
  fileNext:['folder','FindNextFileW','fd-next',[]],
  fileError:['folder','GetLastError','last-error',[]],
  fileEnd:['folder','FindClose','fd-close',[]],
  receiveReply:['response','WinHttpReceiveResponse','wh-receive',[]],
  readyBytes:['response','WinHttpQueryDataAvailable','wh-count',[]],
  readReply:['response','WinHttpReadData','wh-read',[[1,5]]],
  endReply:['response','WinHttpCloseHandle','wh-close',[]],
  beginClip:['board','OpenClipboard','cb-open',[]],
  borrowClip:['board','GetClipboardData','cb-read',[[0,1]]],
  holdClip:['board','GlobalLock','cb-lock',[]],
  dropClip:['board','GlobalUnlock','cb-unlock',[]],
  checkClip:['board','GetLastError','last-error',[]],
  finishClip:['board','CloseClipboard','cb-close',[]],
  lookupRes:['moduleData','FindResourceW','ex-search',[[0,2]]],
  sizeRes:['moduleData','SizeofResource','ex-res-size',[]],
  loadRes:['moduleData','LoadResource','ex-load-data',[]],
  viewRes:['moduleData','LockResource','ex-lock-data',[]],
  peekLoop:['quit','PeekMessageW','peek-msg',[]],
  askExit:['quit','PostQuitMessage','wm-post-quit',[[0,9]]],
  readLoop:['quit','GetMessageW','wm-get',[]],
  startClock:['clock','SetWaitableTimer','timer-set',[[1,12]]],
  waitClock:['clock','WaitForSingleObject','wait',[[0,12]]],
  stopClock:['clock','CancelWaitableTimer','tm-cancel',[]],
  claimPower:['power','PowerSetRequest','set-power',[[0,1]]],
  dropPower:['power','PowerClearRequest','clear-power',[[0,1]]],
  closePower:['power','CloseHandle','handle-close',[]],
  sendStatus:['reports','SetServiceStatus','svc-report',[[0,2]]],
  seeStatus:['reports','QueryServiceStatusEx','service-query',[]],
  keyInfo:['settings','RegQueryInfoKeyW','reg-stats',[]],
  valueAt:['settings','RegEnumValueW','reg-enum',[[0,2],[1,12]]],
  keyEnd:['settings','RegCloseKey','reg-close',[]],
  takeEvents:['recordsHeld','EvtNext','event-next',[[1,3]]],
  closeEvent:['recordsHeld','EvtClose','event-close',[[0,2]]],
  eventError:['recordsHeld','GetLastError','last-error',[]],
  endQuery:['recordsHeld','EvtClose','event-close',[]],
  mixShape:['shapes','CombineRgn','rg-join',[[0,2]]],
  shapeBounds:['shapes','GetRgnBox','rg-box',[]],
  hitShape:['shapes','PtInRegion','rg-test',[[0,2]]],
  toLocal:['coordinates','ScreenToClient','screen-client',[]],
  tileHit:['coordinates','PtInRect','point-test',[[0,1]]],
  toDesktop:['coordinates','ClientToScreen','client-to-screen',[]],
  openWinsock:['startup','WSAStartup','ws-start',[[0,2]]],
  closeWinsock:['startup','WSACleanup','ws-cleanup',[]],
  readProperty:['properties','GetValue','shell-value',[[0,2]]],
  clearProperty:['properties','PropVariantClear','prop-clear',[]],
  openViewer:['processHandles','OpenProcess','open-viewer',[[0,2]]],
  readViewerPid:['processHandles','GetProcessId','query-viewer-id',[]],
  closeViewer:['processHandles','CloseHandle','handle-close',[]],
  timeWorker:['accounting','GetThreadTimes','sc-time',[[0,2]]],
  timeJob:['accounting','GetProcessTimes','sc-times',[[0,1]]],
  drainObjects:['collection','ReadAll','ps-read-all',[]],
  pushObject:['collection','Add','ps-add',[[0,2]]],
  finishObjects:['collection','Complete','ps-finished',[]],
  nodeParent:['walk','CM_Get_Parent','cm-parent',[]],
  nodeChild:['walk','CM_Get_Child','cm-child',[]],
  nodeNext:['walk','CM_Get_Sibling','cm-next',[]],
  pollLock:['ownership','WaitForSingleObject','wait',[[0,2]]],
  dropLock:['ownership','ReleaseMutex','mutex-release',[[0,2]]],
  getLow:['bounds','SafeArrayGetLBound','array-first',[]],
  getHigh:['bounds','SafeArrayGetUBound','array-last',[]],
  arrayItem:['bounds','SafeArrayGetElement','array-get',[[0,8]]],
  newText:['strings','SysAllocStringLen','bstr-new',[[1,3]]],
  countText:['strings','SysStringLen','bstr-read',[]],
  scanText:['strings','lstrlenW','strlen',[]],
  freeText:['strings','SysFreeString','bstr-free',[]],
  jobCount:['indicator','SetProgressValue','progress-value',[[0,4]]],
  pauseJob:['indicator','SetProgressState','progress-state',[]],
  resumeJob:['indicator','SetProgressState','progress-state',[]],
  hideJob:['indicator','SetProgressState','progress-state',[]],
  setWrap:['lines','SetWordWrapping','dw-wrapping',[[0,2]]],
  textMetrics:['lines','GetMetrics','dw-measure',[]],
  previewPipe:['pipe','PeekNamedPipe','pipe-peek',[[1,8]]],
  readPiece:['pipe','ReadFile','file-read',[[1,8]]],
  slotRead:['slots','TlsGetValue','tls-get',[]],
  slotError:['slots','GetLastError','last-error',[]],
  slotSet:['slots','TlsSetValue','tls-set',[[0,2]]],
  slotFree:['slots','TlsFree','tls-free',[]],
  batchNext:['batches','Next','wb-next',[[1,3]]],
  releaseRow:['batches','Release','com-release',[[0,2]]],
  getView:['references','QueryInterface','query-interface',[[0,1]]],
  keepView:['references','AddRef','com-ref',[]],
  dropOriginal:['references','Release','com-release',[]],
  dropView:['references','Release','com-release',[]],
  markRect:['paint','InvalidateRect','dirty',[[0,1]]],
  readBounds:['paint','GetUpdateRect','dirty-bounds',[]],
  openPaint:['paint','BeginPaint','begin-paint',[]],
  closePaint:['paint','EndPaint','end-paint',[]],
  takeSample:['rate','PdhCollectQueryData','pdh-collect',[]],
  showRate:['rate','PdhGetFormattedCounterValue','pdh-display',[]],
  packetCount:['capture','GetNextPacketSize','next-packet',[]],
  acquirePacket:['capture','GetBuffer','capture-get',[]],
  releasePacket:['capture','ReleaseBuffer','capture-release',[[0,4]]],
  beginDoc:['printing','StartDocW','begin-print',[]],
  openPage:['printing','StartPage','begin-page',[]],
  pageLabel:['printing','TextOutW','page-drawing',[[0,1]]],
  closePage:['printing','EndPage','finish-page',[]],
  finishDoc:['printing','EndDoc','finish-print',[]],
  allocA:['heap','HeapAlloc','heap-alloc',[[1,12]]],
  sizeA:['heap','HeapSize','heap-size',[]],
  freeA:['heap','HeapFree','heap-free',[]],
  allocB:['heap','HeapAlloc','heap-alloc',[[1,12]]],
  sizeB:['heap','HeapSize','heap-size',[]],
  freeB:['heap','HeapFree','heap-free',[]],
  enterLock:['critical','TryEnterCriticalSection','try-enter',[]],
  leaveLock:['critical','LeaveCriticalSection','leave-section',[]],
  commitPage:['pages','VirtualAlloc','allocate',[[0,3]]],
  uncommitPage:['pages','VirtualFree','page-state',[[0,3]]],
  readPage:['pages','VirtualQuery','query-page',[[0,3]]],
  getPosted:['messages','PeekMessageW','queue',[]],
  translateKey:['messages','TranslateMessage','key-translate',[]],
  sendPosted:['messages','DispatchMessageW','wndproc',[]],
  seek:['cursor','SetFilePointerEx','win32',[[0,12]]],
  read:['cursor','ReadFile','win32',[[1,12]]],
  signalManual:['events','SetEvent','event',[]],
  checkManual:['events','WaitForSingleObject','wait',[]],
  resetManual:['events','ResetEvent','event',[]],
  signalAuto:['events','SetEvent','event',[]],
  checkAuto:['events','WaitForSingleObject','wait',[]],
  resetAuto:['events','ResetEvent','event',[]],
  take:['semaphore','WaitForSingleObject','wait',[]],
  release:['semaphore','ReleaseSemaphore','release',[[1,3]]],
  sta:['apartment','CoInitializeEx','apartment',[]],
  mta:['apartment','CoInitializeEx','apartment',[]],
  leave:['apartment','CoUninitialize','apartment',[]],
  move:['pen','MoveToEx','context',[[0,8],[0,8]]],
  line:['pen','LineTo','context',[[0,8],[0,8]]],
  position:['pen','GetCurrentPositionEx','context',[]],
  count:['records','GetNumberOfConsoleInputEvents','input-remaining',[]],
  peek:['records','PeekConsoleInputW','input-record',[[1,4]]],
  pop:['records','ReadConsoleInputW','console-read',[[1,4]]],
};

function requireForm(condition:unknown,where:string):asserts condition {
  if(!condition)throw new Error('Program lab · '+where);
}

export function checkPrograms(catalog:WindowsCatalog,slices:Map<string,Slice>){
  const ids=new Set<string>();
  const seen=new Set<string>();
  for(const program of catalog.programs){
    const slice=slices.get('workflow.'+program.id);
    const [component,callName]=examples[program.model];
    requireForm(slice?.chapter?.lab.at===component&&slice.call===callName&&!ids.has(program.id),program.title+' topic');
    ids.add(program.id);
    for(const call of program.calls){
      const [model,name,anchor,fields]=definitions[call.op];
      const where=program.title+' · '+call.label;
      requireForm(model===program.model&&call.name===name&&!seen.has(call.op),where+' command');
      seen.add(call.op);
      requireForm(call.component===anchor&&slice.records.components.some(node=>node.id==='component.'+anchor),where+' anchor');
      requireForm(call.sources.every(key=>Object.hasOwn(catalog.sources,key)),where+' reference');
      requireForm(fields.length===call.fields.length&&call.fields.every(({min,max,value},i)=>fields[i]?.[0]===min&&
        fields[i]?.[1]===max&&value<=max&&value>=min),where+' inputs');
      for(const language of labLanguages){
        const template=call.templates[language];
        requireForm(template.length<=220&&template.includes(name+'(')&&!template.includes('\n'),where+' '+language);
        const parsed=readProgram(program,language,statement(call,language));
        const args=call.fields.map(field=>field.value);
        requireForm(parsed.ok&&JSON.stringify(parsed.ir.commands)===JSON.stringify([{op:call.op,args}]),where+' form '+language);
      }
    }
    for(const language of labLanguages){
      for(const sample of ['starter','solution'] as const){
        const commands=program[sample];
        const result=runProgram(program,language,listing(program,language,commands),'compile');
        requireForm(result.ok&&!result.stopped&&result.won===(sample==='solution')&&
          JSON.stringify(result.ir.commands)===JSON.stringify(commands),program.title+' '+sample+' '+language);
      }
    }
  }
  if(catalog.programs.length)requireForm(seen.size===Object.keys(definitions).length,'Missing operation');
}
