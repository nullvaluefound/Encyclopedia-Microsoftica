import type {Instruction} from '../content/catalog-schema.ts';
import type {ProgramFrame} from './program.ts';

export const sampleWord='ATLAS';
export type ResourceState=
  | {id:'sharedRead';phase:'New'|'Conflict'|'Open'|'Closed';offset:number;chunk:string;retried:boolean;eof:boolean}
  | {id:'reservation';phase:'Free'|'Reserved'|'Released';committed:boolean[];page:number;span:number;observed:boolean;split:boolean}
  | {id:'settingRead';phase:'New'|'Open'|'Closed';size:number;capacity:number;data:'Empty'|'Undefined'|'125';retry:boolean;recovered:boolean}
  | {id:'streamEnd';phase:'Connected'|'Drained'|'End'|'Closed';chunk:string;received:string;peek:boolean;checked:boolean;reads:number};

export function beginResource(id:ResourceState['id']):ResourceState{
  switch(id){
    case 'sharedRead':return {id,phase:'New',offset:0,chunk:'',retried:false,eof:false};
    case 'reservation':return {id,phase:'Free',committed:[],page:-1,span:0,observed:false,split:false};
    case 'settingRead':return {id,phase:'New',size:0,capacity:0,data:'Empty',retry:false,recovered:false};
    case 'streamEnd':return {id,phase:'Connected',chunk:'',received:'',peek:false,checked:false,reads:0};
  }
}

export function pageState(s:Extract<ResourceState,{id:'reservation'}>,i:number){
  return s.phase==='Reserved'?s.committed[i]?'Committed':'Reserved':'Free';
}
export function resourceLabel(s:ResourceState){
  switch(s.id){
    case 'sharedRead':return s.phase==='Open'?(s.eof?'End of file':'Offset '+s.offset):s.phase;
    case 'reservation':return s.phase==='Reserved'?s.committed.filter(Boolean).length*4+' KiB committed':s.phase;
    case 'settingRead':return s.data==='125'?s.phase+' · 125%':s.size&&s.phase==='Open'?'Open · need 4 B':s.phase;
    case 'streamEnd':return s.phase==='Connected'?(sampleWord.length-s.received.length)+' B waiting':s.phase;
  }
}
type Result={state:ResourceState;answer:string;note:string;kind:ProgramFrame['kind'];won:boolean};
function report(state:ResourceState,answer:string,note:string,won=false,kind:Result['kind']='success'):Result{
  return {state,answer,note,won,kind};
}
function stop(s:ResourceState,note:string){
  return report(s,'Sequence stopped',note,false,'stopped');
}

// The editor can choose only a published statement with bounded numeric
// fields. The small fixtures below contain all the data that can be read.
// A stopped step preserves the previous snapshot and cannot award credit.
export function advanceResource(s:ResourceState,{op,args}:Instruction):Result{
  const [n=0,flag=0]=args;
  switch(s.id){
    case 'sharedRead':{
      if(op==='openBook'){
        if(s.phase==='Open')return stop(s,'Close your current handle first. Replacing the variable would lose the reference you still own.');
        if(!n)return report({...s,phase:'Conflict',offset:0,chunk:'',retried:false,eof:false},
          'INVALID_HANDLE_VALUE · ERROR_SHARING_VIOLATION',
          'The viewer already reads this file. Your exclusive request would prohibit that access. No new handle was created. Retry with sharing set to 1.',false,'refused');
        return report({...s,phase:'Open',offset:0,chunk:'',retried:s.phase==='Conflict',eof:false},
          'Read handle · offset 0','Both readers allow the other to read. Opening succeeds. The sequential hint describes intended access, without promising a cache hit.');
      }
      if(s.phase!=='Open')return stop(s,s.phase==='Conflict'?'The previous open failed. Retry with sharing set to 1 before reading or closing.':
        'There is no live handle in your variable. Open the sample file before reading it or closing it.');
      if(op==='readBook'){
        const chunk=sampleWord.slice(s.offset,s.offset+n);
        const after={...s,offset:s.offset+chunk.length,chunk,eof:!chunk};
        if(!chunk)return report(after,'TRUE · 0 bytes · end of file',
          'A synchronous read has reached the end. No new bytes are available. Close the successful open once.');
        const short=chunk.length<n;
        return report(after,'TRUE · '+chunk.length+' of '+n+' B · '+chunk,short?
          'Only '+chunk.length+' '+(chunk.length===1?'byte':'bytes')+' remained at the old position. Use the returned count. A further read can confirm the end.':
          'The cached bytes were copied. The file pointer advances by the number returned. A full result alone cannot tell you whether more bytes follow.',
          false,short?'partial':'success');
      }
      if(op==='closeBook')return report({...s,phase:'Closed'},'TRUE · Closed your handle',
        s.eof?'The end was confirmed before cleanup. The other viewer keeps its own open file.':
        'Closing releases this handle. It proves nothing about whether more bytes were available. Read until the count is zero to test for the end.',
        s.retried&&s.eof);
      break;
    }
    case 'reservation':{
      if(op==='reservePair'){
        if(s.phase==='Reserved')return stop(s,'This sample has space for a single base address. Release the old reservation before replacing it.');
        return report({...s,phase:'Reserved',committed:[false,false],page:-1,span:0,observed:false,split:false},
          'Base address returned · 8 KiB reserved','Both page addresses belong to the process. Neither page has been committed yet.');
      }
      if(s.phase!=='Reserved')return stop(s,'Reserve the range first. The page array in this example is valid only during that reservation.');
      if(op==='commitOne'||op==='dropOne'){
        const commit=op==='commitOne';
        const same=s.committed[n]===commit;
        const committed=s.committed.map((v,i)=>i===n?commit:v);
        const both=committed.every(Boolean);
        const firstOnly=committed[0]&&!committed[1];
        return report({...s,committed,page:-1,span:0,observed:s.observed&&!!(both||firstOnly),
          split:s.split&&!!firstOnly},
          (commit?'Address returned':'TRUE')+' · page '+n+(commit?' committed':' reserved'),same?
          'The requested state already held. The call succeeds without changing the number of committed pages.':
          commit?'This page is committed with read/write protection. A physical page need not be present yet.':
          'The address remains reserved. Access would need another commit. Any contents of this page have been discarded.');
      }
      if(op==='inspectPage'){
        const span=n===0&&s.committed[0]===s.committed[1]?2:1;
        const firstOnly=!!s.committed[0]&&!s.committed[1];
        const observed=s.observed||(span===2&&!!s.committed[0]);
        const split=s.split||(n===0&&firstOnly&&s.observed);
        return report({...s,page:n,span,observed,split},(s.committed[n]?'MEM_COMMIT':'MEM_RESERVE')+' · '+(4*span)+' KiB',
          n===1?'The query starts on the second page and looks forward. It cannot include the earlier page.':
          span===2?'Both pages share this state and allocation. RegionSize covers the two pages together.':
          'The next page has different attributes. RegionSize stops after the first page even though the allocation continues.');
      }
      if(op==='releasePair')return report({...s,phase:'Released',committed:[],page:-1,span:0},'TRUE · 8 KiB released',
        'MEM_RELEASE with the original base and zero size releases both pages. Any remaining committed page is decommitted as part of release.',s.split);
      break;
    }
    case 'settingRead':{
      if(op==='openSetting'){
        if(s.phase==='Open')return stop(s,'The previous key is still open. Use RegCloseKey before taking another result in the same variable.');
        return report({...s,phase:'Open',capacity:0,size:0,data:'Empty',retry:false,recovered:false},
          'ERROR_SUCCESS · key open','The program has a key with query access. It has not yet read the FontScale value.');
      }
      if(s.phase!=='Open')return stop(s,'The example needs an open settings key. Use RegOpenKeyExW before a query or close.');
      if(op==='sizeSetting')return report({...s,size:4,capacity:0},'ERROR_SUCCESS · size 4 B',
        'With no destination, RegGetValueW reports the byte count. It does not fill or repair a data buffer.');
      if(op==='readSetting'){
        const success=n===4;
        const after={...s,capacity:n,size:4,retry:n===2,recovered:success&&(s.retry||s.recovered)};
        return success?report({...after,data:'125'},'ERROR_SUCCESS · 4 B · 125%',
          'The DWORD fits. The 125 is an application preference, while 4 is the byte count Windows returned.'):
          report({...after,data:'Undefined'},'ERROR_MORE_DATA · need 4 B',
          'The buffer offered '+n+' B. Use the returned required size to retry. No zero-on-failure flag was used, so do not read the destination.',false,'partial');
      }
      if(op==='closeSetting')return report({...s,phase:'Closed'},'ERROR_SUCCESS · key closed',
        s.data==='125'?'The handle has been released. The DWORD already copied into the caller’s storage is still 125.':
        'Closing this handle does not fetch a missing result. Check the return status and retry a small buffer before closing.',s.recovered);
      break;
    }
    case 'streamEnd':{
      if(s.phase==='Closed')return stop(s,'The socket has already been closed. No further calls in this exercise can use it.');
      if(op==='receiveWord'){
        const peek=flag===1;
        const chunk=sampleWord.slice(s.received.length,s.received.length+n);
        if(!chunk)return report({...s,phase:'End',chunk,peek},'0 · orderly end',
          'The peer ended its sending side gracefully and the receive queue is empty. This is a successful zero-byte return.');
        const received=s.received+(peek?'':chunk);
        const checked=s.checked||peek&&chunk==='AT'&&!s.received;
        return report({...s,phase:received.length===sampleWord.length?'Drained':'Connected',
          chunk,received,peek,checked,reads:s.reads+Number(!peek)},chunk.length+' of '+n+' B · '+chunk+(peek?' · peek':''),
          peek?'MSG_PEEK copies the bytes without consuming them. The next ordinary receive can still read the same prefix.':
          'The sample consumes these bytes in order. Only the returned bytes are valid. Another positive-length receive distinguishes more data from an orderly end.',
          false,chunk.length<n?'partial':'success');
      }
      if(op==='endStream')return report({...s,phase:'Closed'},'0 · socket closed',
        s.phase==='End'?'The receiver confirmed the orderly end before releasing its socket with closesocket.':
        'The local socket is closed. This alone does not show that the peer finished sending or that you read all the bytes.',
        s.checked&&s.phase==='End'&&s.reads>=2);
      break;
    }
  }
  return stop(s,'Use a call from this exercise’s palette.');
}
