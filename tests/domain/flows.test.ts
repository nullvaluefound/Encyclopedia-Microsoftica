import {describe,expect,it} from 'vitest';
import {advanceFlow,beginFlow,type Flow} from '../../src/domain/simulation/flows.ts';
import type {Instruction,Operation,Program} from '../../src/domain/content/catalog-schema.ts';

type Call=Operation|[Operation,...number[]];
function testFlow(model:Program['model'],...calls:Call[]){
  const first=beginFlow(model);
  if(!first)throw Error('Missing flow '+model);
  let state:Flow=first;
  let previous:Instruction|undefined;
  return calls.map(call=>{
    const [op,...args]=typeof call==='string'?[call]:call;
    const step={op,args};
    const old=JSON.stringify(state);
    const result=advanceFlow(state,step,previous);
    expect(JSON.stringify(state)).toBe(old);
    expect(result.state.id).toBe(model);
    expect(result.answer).not.toMatch(/undefined|NaN/);
    expect(result.note.length).toBeGreaterThan(20);
    if(result.kind==='stopped'){
      expect(result.state).toBe(state);
      expect(result.won).toBe(false);
    }
    state=result.state;
    previous=step;
    return result;
  });
}
function last(model:Program['model'],...calls:Call[]){
  const item=testFlow(model,...calls).at(-1);
  if(!item)throw Error('No calls');
  return item;
}

describe('Resource and lifetime exercises',()=>{
  it('distinguishes a missing search from an exhausted open one',()=>{
    const missing=testFlow('folder',['fileFirst',2],'fileError','fileEnd');
    expect(missing.map(x=>x.kind)).toEqual(['refused','success','stopped']);
    expect(missing[1]?.answer).toBe('ERROR_FILE_NOT_FOUND');
    const all=testFlow('folder',['fileFirst',0],'fileNext','fileNext','fileNext','fileError','fileEnd','fileNext');
    expect(all[4]?.answer).toBe('ERROR_NO_MORE_FILES');
    expect(all[5]).toMatchObject({won:true,state:{phase:'Closed',names:['Part10.txt','Part2.txt','Notes.txt']}});
    expect(all[6]?.kind).toBe('stopped');
    expect(last('folder',['fileFirst',0],'fileNext','fileNext','fileEnd').won).toBe(false);
    expect(last('folder',['fileFirst',1],'fileNext','fileError','fileEnd').won).toBe(false);
    expect(last('folder',['fileFirst',1],'fileError').kind).toBe('stopped');
  });
  it('keeps a positive short read separate from a successful zero-byte end',()=>{
    const prefix:Call[]=['receiveReply','readyBytes',['readReply',5],'readyBytes',['readReply',5]];
    const trail=testFlow('response',...prefix,['readReply',1],'endReply','readyBytes');
    expect(trail[2]).toMatchObject({kind:'partial',state:{received:'NOT',count:3,phase:'Body'}});
    expect(trail[3]?.answer).toContain('5 bytes ready');
    expect(trail[4]).toMatchObject({state:{received:'NOTEBOOK',count:5,phase:'Body'}});
    expect(trail[5]).toMatchObject({state:{received:'NOTEBOOK',count:0,phase:'End'}});
    expect(trail[6]?.won).toBe(true);
    expect(trail[7]?.kind).toBe('stopped');
    expect(last('response',...prefix,'endReply').won).toBe(false);
    expect(last('response',['readReply',1]).kind).toBe('stopped');
    expect(last('response','receiveReply','readyBytes',['readReply',3],['readReply',5],['readReply',1],'endReply').won).toBe(false);
  });
  it('balances nested clipboard locks and checks the zero unlock result before closing',()=>{
    const open:Call[]=['beginClip',['borrowClip',0],'holdClip'];
    const result=testFlow('board',...open,'holdClip','dropClip','dropClip','checkClip','finishClip','holdClip');
    expect(result[4]?.answer).toContain('still locked');
    expect(result[5]?.answer).toContain('FALSE');
    expect(result[6]?.answer).toBe('NO_ERROR');
    expect(result[7]).toMatchObject({won:true,state:{open:false,borrowed:false,copied:true,locks:0}});
    expect(result[8]?.kind).toBe('stopped');
    expect(last('board',...open,'finishClip').kind).toBe('stopped');
    expect(last('board',...open,'dropClip','finishClip').won).toBe(false);
    expect(last('board','beginClip',['borrowClip',1],'holdClip').kind).toBe('stopped');
  });
  it('invalidates sizes and pointers on a new resource lookup',()=>{
    expect(last('moduleData',['lookupRes',0],'viewRes').kind).toBe('stopped');
    expect(last('moduleData',['lookupRes',1],'sizeRes','loadRes','viewRes')).toMatchObject({won:false,state:{size:6,pointer:true}});
    expect(last('moduleData',['lookupRes',0],'sizeRes','loadRes','viewRes',['lookupRes',2])).toMatchObject({
      won:false,state:{size:0,loaded:false,pointer:false},kind:'refused',
    });
    expect(last('moduleData',['lookupRes',0],'loadRes','sizeRes','viewRes').won).toBe(false);
  });
});

describe('Timing and reporting exercises',()=>{
  it('preserves quit until retrieval and distinguishes a wait from zero',()=>{
    expect(last('quit','peekLoop','readLoop').kind).toBe('stopped');
    const calls=testFlow('quit','peekLoop',['askExit',7],'peekLoop','readLoop','readLoop');
    expect(calls[2]).toMatchObject({state:{code:7,exited:false},kind:'success'});
    expect(calls[3]).toMatchObject({answer:'0 · WM_QUIT · wParam 7',won:true});
    expect(calls[4]?.kind).toBe('stopped');
    expect(last('quit',['askExit',0],'readLoop').answer).toContain('wParam 0');
  });
  it('advances the ideal clock by the smaller of wait budget and remaining time',()=>{
    const run=testFlow('clock',['startClock',6],['waitClock',2],['waitClock',12],['startClock',6],'stopClock',['waitClock',6]);
    expect(run.map(s=>s.state.id==='clock'&&s.state.now)).toEqual([0,2,6,6,6,12]);
    expect(run.map(s=>s.kind)).toEqual(['success','timeout','success','success','success','timeout']);
    expect(run[5]?.won).toBe(true);
    expect(last('clock',['startClock',2],['waitClock',2],['waitClock',0])).toMatchObject({state:{now:2,due:-1},kind:'timeout'});
    expect(last('clock',['startClock',4],['startClock',11],['waitClock',10])).toMatchObject({state:{now:10,due:11},kind:'timeout'});
  });
  it('balances power types independently before allowing cleanup',()=>{
    const both:Call[]=[['claimPower',1],['claimPower',0],['claimPower',0]];
    expect(last('power',...both,'closePower').kind).toBe('stopped');
    expect(last('power',...both,['dropPower',1],['dropPower',1])).toMatchObject({state:{system:2,display:0},kind:'stopped'});
    expect(last('power',...both,['dropPower',1],['dropPower',0],['dropPower',0],'closePower').won).toBe(true);
    expect(last('power',...both,['dropPower',0],['dropPower',1],['dropPower',0],'closePower').won).toBe(false);
  });
  it('polls only the latest reported checkpoint and never advances it by reading',()=>{
    expect(last('reports',['sendStatus',0],'seeStatus','seeStatus')).toMatchObject({state:{phase:0,observed:0,observations:1}});
    expect(last('reports',['sendStatus',0],['sendStatus',2]).kind).toBe('stopped');
    expect(last('reports',['sendStatus',0],['sendStatus',1],'seeStatus',['sendStatus',2],'seeStatus').won).toBe(false);
  });
});

describe('Data and graphics exercises',()=>{
  it('requires an actual registry retry with restored capacity',()=>{
    const start:Call[]=['keyInfo',['valueAt',0,4]];
    const finish:Call[]=[['valueAt',1,4],['valueAt',2,10],'keyEnd'];
    expect(last('settings',...start).answer).toContain('10 B needed');
    expect(last('settings',...start,...finish).won).toBe(false);
    expect(last('settings',...start,['valueAt',0,10],...finish).won).toBe(true);
    expect(last('settings',...start,['valueAt',0,10],...finish,'keyInfo').kind).toBe('stopped');
  });
  it('ties each event to its batch, even at the same array position',()=>{
    const first:Call[]=[['takeEvents',2],['closeEvent',1],['closeEvent',0]];
    expect(last('recordsHeld',...first,['takeEvents',2])).toMatchObject({state:{slots:['C']},kind:'partial'});
    expect(last('recordsHeld',...first,['takeEvents',2],['closeEvent',1]).kind).toBe('stopped');
    expect(last('recordsHeld',['takeEvents',2],['takeEvents',2]).kind).toBe('stopped');
    expect(last('recordsHeld',['takeEvents',2],'endQuery')).toMatchObject({state:{slots:[],phase:'Closed'},won:false});
    expect(last('recordsHeld',...first,['takeEvents',2],['closeEvent',0],['takeEvents',2],'eventError','endQuery').won).toBe(true);
    expect(last('recordsHeld',...first,['takeEvents',2],['closeEvent',0],['takeEvents',2],'endQuery').won).toBe(false);
  });
  it('keeps exclusive OR gaps even where both enclosing rectangles match',()=>{
    for(const [mode,expected] of [[0,[true,true,true]],[1,[false,true,false]],[2,[true,false,true]]] as const){
      for(const point of [0,1,2]){
        expect(last('shapes',['mixShape',mode],'shapeBounds',['hitShape',point]))
          .toMatchObject({state:{inside:expected[point],box:true}});
      }
    }
    const result=testFlow('shapes',['mixShape',0],'shapeBounds',['hitShape',1],['mixShape',2],'shapeBounds',['hitShape',1]);
    expect(result[1]?.answer).toBe(result[4]?.answer);
    expect(result[5]?.won).toBe(true);
    expect(last('shapes',['mixShape',0],['hitShape',1],['mixShape',2],'shapeBounds',['hitShape',1]).won).toBe(false);
  });
  it('protects coordinate space and puts the shared edge on the right',()=>{
    const result=testFlow('coordinates','toLocal',['tileHit',0],['tileHit',1],'toDesktop');
    expect(result[1]?.answer).toContain('FALSE');
    expect(result[2]?.answer).toContain('TRUE');
    expect(result[3]).toMatchObject({won:true,state:{local:false}});
    expect(last('coordinates','toLocal','toLocal').kind).toBe('stopped');
    expect(last('coordinates',['tileHit',1]).kind).toBe('stopped');
    expect(last('coordinates','toLocal',['tileHit',1],['tileHit',0],'toDesktop').won).toBe(false);
  });
  it('counts Winsock starts across versions and stops before an unmatched cleanup',()=>{
    const items=testFlow('startup',['openWinsock',0],['openWinsock',2],'closeWinsock','closeWinsock','closeWinsock');
    expect(items.map(x=>x.state.id==='startup'&&x.state.starts)).toEqual([1,2,1,0,0]);
    expect(items[3]?.won).toBe(true);
    expect(items[4]?.kind).toBe('stopped');
    expect(last('startup',['openWinsock',0],'closeWinsock',['openWinsock',2],'closeWinsock').won).toBe(false);
  });
  it('separates a missing key from clearing the output slot',()=>{
    const r=testFlow('properties',['readProperty',2],'clearProperty');
    expect(r[0]).toMatchObject({answer:'S_OK · VT_EMPTY · absent',state:{key:2}});
    expect(r[1]).toMatchObject({state:{key:-1}});
    expect(last('properties',['readProperty',1],['readProperty',0]).kind).toBe('stopped');
    expect(last('properties',['readProperty',0],'clearProperty').won).toBe(false);
  });
  it('deduplicates worker readings and requires the correct owner',()=>{
    expect(last('accounting',['timeWorker',0],['timeWorker',0],['timeJob',1])).toMatchObject({state:{rows:[0],matches:false}});
    expect(last('accounting',['timeWorker',0],['timeWorker',2],['timeJob',1]).won).toBe(false);
    expect(last('accounting',['timeWorker',1],['timeWorker',0],['timeJob',1]).won).toBe(true);
    expect(last('accounting',['timeWorker',2],['timeJob',0])).toMatchObject({state:{matches:true},won:false});
  });
  it('keeps the two NULL outcomes distinct and stops stale or missing handle use',()=>{
    const denied:Call=['openViewer',2],invalid:Call=['openViewer',1],open:Call=['openViewer',0];
    const run=testFlow('processHandles',invalid,denied,open,'readViewerPid','closeViewer');
    expect(run.map(x=>x.answer)).toEqual(['NULL · ERROR_INVALID_PARAMETER (87)','NULL · ERROR_ACCESS_DENIED (5)',
      '0x40 · Viewer','2400','TRUE · 0x40 closed']);
    expect(run.map(x=>x.kind)).toEqual(['refused','refused','success','success','success']);
    expect(run.map(x=>x.won)).toEqual([false,false,false,false,true]);
    expect(run.at(-1)?.state).toMatchObject({phase:'Closed',observed:true,compared:true});
    expect(last('processHandles',denied,open,'closeViewer').won).toBe(false);
    expect(last('processHandles',denied,invalid,open,'readViewerPid','closeViewer').won).toBe(false);
    expect(last('processHandles',denied,open,'readViewerPid','closeViewer',open,'closeViewer').won).toBe(false);
    for(const action of ['readViewerPid','closeViewer'] as const){
      for(const start of [[],[denied],[invalid],[open,'closeViewer']] as Call[][]){
        expect(last('processHandles',...start,action).kind).toBe('stopped');
      }
    }
    for(const command of [denied,open,invalid])expect(last('processHandles',open,command).kind).toBe('stopped');
  });
  it('allows draining after completion but blocks an insertion',()=>{
    const start:Call[]=['drainObjects',['pushObject',2],'finishObjects'];
    const r=testFlow('collection',...start,'drainObjects','drainObjects');
    expect(r.map(x=>x.state.id==='collection'&&x.state.items)).toEqual(['','C','C','','']);
    expect(r[3]).toMatchObject({state:{last:'C'}});
    expect(r[4]?.won).toBe(true);
    expect(last('collection',...start,['pushObject',0]).kind).toBe('stopped');
    expect(last('collection','drainObjects','finishObjects','drainObjects').won).toBe(false);
  });
});
