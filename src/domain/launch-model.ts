import type {Drawing} from './illustration.ts';

import {callers,processRequests} from './simulation/viewer-data.ts';
export {callers,processRequests};

export const launchFlags=3;
export const settings=[
  {key:1,field:'Show',value:'Maximized',part:'wShowWindow'},
  {key:2,field:'Size',value:'800 × 600',part:'dwXSize, dwYSize'},
  {key:4,field:'Position',value:'Ignored',part:'dwX, dwY'},
] as const;

export function inspectProcessHandle(chosen:0|1|2,stage:number){
  const request=processRequests[chosen],{handle,error,target,pid,code}=request;
  const before=stage===0,after=stage===2;
  const live=stage===1&&!!handle;
  const returned=before?'Pending':handle??'NULL';
  const state=live?'Open':after&&handle?'Closed':'Empty';
  const operation=before?'Request a limited query':after?(handle?'CloseHandle('+handle+')':'Skip CloseHandle'):
    handle?'OpenProcess returned '+handle:code+' · '+error;
  const explanation=before?target+' · PID '+pid+'. The caller asks for 0x1000 without inheritance.':
    after?handle?'The caller released its real handle once. The viewer continues running.':
      'The request failed. There is no handle to close. The caller keeps the error it saved.':
    handle?'The table now has an entry for this handle. The ID and handle identify different things.':
      'Capture GetLastError now. '+(pid===0?'OpenProcess rejects the idle PID of zero.':'The helper denies the query in this snapshot.');
  return {request,returned,state,operation,live,explanation};
}

export const assignments=['MODE=UI','TMP=D:\\A'] as const;
export const block=assignments.join('\0')+'\0\0';
export const ranges=[
  {start:0,end:assignments[0].length},
  {start:assignments[0].length+1,end:block.length-2},
  {start:block.length-1,end:block.length-1},
] as const;
export const folder=assignments[1].slice(4)+'\\';
export const sizes=[4,6,16] as const;

export function launchResult({scene,chosen}:Drawing<'launch'>):string {
  switch(scene){
    case 'flags':{
      const {key,field}=settings[chosen],value=launchFlags&key;
      return launchFlags+' & '+key+' = '+value+' · '+(value?field.toLowerCase()+' setting':'no position');
    }
    case 'pid':
    case 'tid':{
      const a=callers[0][scene],b=callers[chosen][scene];
      return a+(a===b?' = ':' ≠ ')+b+' · '+callers[chosen].name;
    }
    case 'handle':{
      const {handle,error}=processRequests[chosen];
      return handle?handle+' · closed once':'NULL · error '+error;
    }
    case 'strings':return 'Entry '+chosen+' · '+(chosen===2?'end of block':assignments[chosen]);
    case 'temp':{
      const left=sizes[chosen]-folder.length-1;
      return left<0?'Need '+(folder.length+1)+' · no complete path':
        'Length '+folder.length+' · '+(left?left+' units spare':'exact fit');
    }
  }
}
