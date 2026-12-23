import { describe, expect, it } from 'vitest';
import { staticContentManifest } from '../../src/adapters/content/static-content-manifest.ts';
import { catalogIdentity, windowsCatalog } from '../../src/adapters/content/windows.ts';
import { createAtlas } from '../../src/domain/atlas.ts';
import { search } from '../../src/domain/lookup.ts';
import { readImport } from '../../src/domain/learning.ts';
import { hasDraft, reduce, start } from '../../src/application/workbench.ts';
import { CatalogSchema, labLanguages, type Program, type Operation, type Instruction } from '../../src/domain/content/catalog-schema.ts';
import { checkPrograms } from '../../src/domain/content/programs.ts';
import { listing, statement, readProgram, runProgram } from '../../src/domain/simulation/program.ts';
import { alignRuns,defaultPair,programTakes,savedRunCount,tryChange } from '../../src/application/program-runs.ts';
import { callIndex,callNeighborhood } from '../../src/application/call-index.ts';
import { compareStatement, translatedLine } from '../../src/application/program-comparison.ts';

if(!('manifest' in staticContentManifest))throw new Error('Missing file-open pack');
const manifest=staticContentManifest.manifest;
const data=CatalogSchema.parse(windowsCatalog);
const atlas=createAtlas(manifest,data,catalogIdentity.digest);
const digest=catalogIdentity.digest;
const example=(id:Program['id'])=>data.programs.find(p=>p.id===id) as Program;
const seq=(...steps:(Operation|[Operation,...number[]])[]):Instruction[]=>steps.map(s=>{
  if(typeof s==='string')return {op:s,args:[]};
  const [op,...args]=s;
  return {op,args};
});
function run(id:Program['id'],commands:Instruction[]){
  const p=example(id);
  const result=runProgram(p,'c',listing(p,'c',commands),digest);
  if(!result.ok)throw new Error(result.error.message);
  return result;
}
describe('bounded multi-call programs',()=>{
  it('shows the child status separately from success and preserves both returned handle lifetimes',()=>{
    const id='lifetime';
    const steps=seq(['startChild',1],['waitChild',0],'statusChild',['waitChild',3],
      ['waitChild',9],['waitChild',6],'statusChild','closeChild','closePrimary');
    const result=run(id,steps);
    expect(result.won).toBe(true);
    expect(result.timeline.map(f=>f.answer)).toEqual([
      'TRUE · PID 5020 · TID 7160','WAIT_TIMEOUT · 0 ms','TRUE · 259 · STILL_ACTIVE',
      'WAIT_TIMEOUT · 3 ms','WAIT_OBJECT_0 · 5 ms','WAIT_OBJECT_0 · 0 ms',
      'TRUE · 5 · input declined','TRUE · process handle closed','TRUE · primary thread handle closed',
    ]);
    expect(result.timeline.map(f=>f.kind)).toEqual([
      'success','timeout','partial','timeout','success','success','success','success','success',
    ]);
    expect(result.timeline[0]?.after.flow).toMatchObject({handle:true,primary:true,elapsed:0,observed:-1});
    expect(result.timeline[7]?.after.flow).toMatchObject({handle:false,primary:true,elapsed:8,observed:5});
    expect(result.timeline[8]?.after.flow).toMatchObject({handle:false,primary:false,elapsed:8,observed:5});
    for(const op of ['waitChild','statusChild','closePrimary','closeChild']){
      expect(run(id,steps.filter(step=>step.op!==op)).won,op).toBe(false);
    }
    const noTimeout=run(id,seq(['startChild',1],['waitChild',8],'statusChild','closePrimary','closeChild'));
    expect(noTimeout).toMatchObject({won:false,stopped:false});
    expect(run(id,seq(['startChild',0],['waitChild',4],'statusChild')).timeline[2]?.answer).toBe('TRUE · 0 · preview ready');
  });
  it('identifies the live worker and distinguishes the PID from the TID and tile count',()=>{
    const id='thread-owner';
    const steps=seq(['startWorker',1],'ownerWorker','idWorker',['waitWorker',3],'statusWorker',
      ['waitWorker',3],'statusWorker','closeWorker');
    const result=run(id,steps);
    expect(result.won).toBe(true);
    expect(result.timeline.map(f=>f.answer)).toEqual([
      'Thread handle · TID 6104','4200 · viewer PID','6104 · worker TID',
      'WAIT_TIMEOUT · 3 ms','TRUE · 259 · STILL_ACTIVE','WAIT_OBJECT_0 · 3 ms',
      'TRUE · 12 · twelve tiles','TRUE · thread handle closed',
    ]);
    for(const op of ['idWorker','ownerWorker','statusWorker','waitWorker','closeWorker']){
      expect(run(id,steps.filter(step=>step.op!==op)).won,op).toBe(false);
    }
    const late=run(id,seq(['startWorker',1],['waitWorker',12],'idWorker'));
    expect(late.stopped).toBe(true);
    expect(late.timeline[2]?.note).toContain('In this lesson');
    expect(run(id,seq(['startWorker',0],['waitWorker',2],'statusWorker')).timeline[2]?.answer).toBe('TRUE · 4 · four tiles');
  });
  it('bounds each wait, keeps a running job separate from its handle and stops before reuse',()=>{
    for(const child of [true,false]){
      const id=child?'lifetime':'thread-owner';
      const create:Operation=child?'startChild':'startWorker';
      const wait:Operation=child?'waitChild':'waitWorker';
      const release:Operation=child?'closeChild':'closeWorker';
      const query:Operation=child?'statusChild':'statusWorker';
      for(const slot of [0,1]){
        const duration=(child?4:2)+slot*4;
        for(let ms=0;ms<=12;ms++){
          const result=run(id,seq([create,slot],[wait,ms],query));
          expect(result.timeline[1]?.after.flow).toMatchObject({elapsed:Math.min(ms,duration),timedOut:ms<duration});
          expect(result.timeline[2]?.kind).toBe(ms<duration?'partial':'success');
        }
        const early=run(id,seq([create,slot],release));
        expect(early).toMatchObject({stopped:false,won:false});
        expect(early.timeline[1]?.after.flow).toMatchObject({elapsed:0,handle:false,observed:-1});
        expect(early.timeline[1]?.note).toContain('keeps running');
        for(const sequence of [seq(release),seq([wait,1]),seq(query),seq([create,slot])]){
          if(sequence[0]?.op!==create)expect(run(id,sequence).stopped).toBe(true);
          expect(run(id,[...seq([create,slot],release),...sequence]).stopped).toBe(true);
        }
        expect(run(id,seq([create,slot],[create,slot])).stopped).toBe(true);
      }
    }
    const double=run('lifetime',seq(['startChild',1],'closePrimary','closePrimary','statusChild'));
    expect(double.stopped).toBe(true);
    expect(double.timeline).toHaveLength(3);
  });
  it('associates each palette call with its own recorded component, references and directed links in every language',()=>{
    for(const program of data.programs){
      for(const language of labLanguages)for(const operation of program.calls){
        const source='\n  '+statement(operation,language);
        const run=runProgram(program,language,source,digest);
        if(!run.ok)throw new Error(operation.name+' '+language);
        const index=callIndex(atlas,program,run);
        expect(index.entries).toHaveLength(1);
        const entry=index.entries[0];
        if(!entry)throw Error('Missing call');
        expect(index.atlas.workflow.id).toBe('workflow.'+program.id);
        expect(entry.call).toBe(operation);
        expect(entry.range.line).toBe(2);
        expect(source.slice(entry.range.start,entry.range.end)).toBe(source.trim());
        expect(entry.node.id).toBe('component.'+operation.component);
        expect(entry.frame?.range).toEqual(entry.range);
        const {node,steps,links}=callNeighborhood(index.atlas,entry.node.id);
        expect(links.length).toBeGreaterThan(0);
        expect(steps).toEqual(index.atlas.events.flatMap((e,i)=>e.componentId===node.id?[i+1]:[]));
        for(const {related,edge,outgoing} of links){
          expect(edge.fromId).toBe(outgoing?node.id:related.id);
          expect(edge.toId).toBe(outgoing?related.id:node.id);
          expect(index.atlas.indexed.get(related.id)).toBe(related);
          expect(edge.sourceIds.length).toBeGreaterThan(0);
          for(const source of [...edge.sourceIds,...node.sourceIds,...related.sourceIds])
            expect(index.atlas.get(source)?.kind).toBe('source');
        }
      }
    }
  });
  it('indexes lines after a stop without inventing a frame or an edge between adjacent statements',()=>{
    const program=example('windows-ui');
    const sample=listing(program,'python',seq('registerView','checkView',['showView',1],'measureView'));
    const padded='\n'+sample.replaceAll('\n','\n\n');
    const result=runProgram(program,'python',padded,digest);
    if(!result.ok)throw Error('Expected an accepted sample');
    const index=callIndex(atlas,program,result);
    expect(result.stopped).toBe(true);
    expect(index.entries.map(c=>[c.range.line,c.call.name,c.frame?.kind])).toEqual([
      [2,'RegisterClassExW','success'],[4,'IsWindowVisible','stopped'],
      [6,'ShowWindow',undefined],[8,'GetClientRect',undefined],
    ]);
    const {links}=callNeighborhood(index.atlas,'component.winclass');
    expect(links.some(l=>l.related.id==='component.hwnd')).toBe(false);
    const compact=runProgram(program,'python',sample,digest);
    expect(compact.ok&&compact.key).toBe(result.key);
  });
  it('follows call ordinals past blank lines and never moves playback beyond a stop',()=>{
    const program=example('windows');
    const result=runProgram(program,'c','\n'+listing(program,'c',program.starter).replaceAll('\n','\n\n'),digest);
    if(!result.ok)throw Error('Unexpected parsing error');
    expect(translatedLine(result.timeline,-1,4)).toBe(2);
    expect(translatedLine(result.timeline,-1,5)).toBe(3);
    expect(translatedLine(result.timeline,1,6)).toBe(2);
    expect(translatedLine(result.timeline,-1,48)).toBe(3);
  });
  it('registers and releases a desktop class around an instance and distinguishes previous visibility from success',()=>{
    const program=example('windows-ui');
    const result=run(program.id,program.solution);
    expect(result.won).toBe(true);
    expect(result.timeline.map(f=>f.after.flow?.id==='viewLife'?f.after.flow.phase:undefined)).toEqual(['Registered','Live','Live','Live','Live','Live','Destroyed','Released']);
    expect(result.timeline[1]?.after.flow).toMatchObject({title:0,visible:false,width:640,height:360});
    expect(result.timeline[3]).toMatchObject({answer:'0 · was hidden → visible',after:{flow:{title:2,visible:true}}});
    expect(result.timeline[4]).toMatchObject({answer:'Nonzero · visible style',after:{flow:{checked:true}}});
    expect(result.timeline[5]?.note).toContain('(639, 359)');
    const hidden=run(program.id,[...program.solution.slice(0,6),...seq(['showView',0],'checkView',['showView',1],'destroyView','releaseView')]);
    expect(hidden.timeline[6]).toMatchObject({answer:'Nonzero · was visible → hidden',after:{flow:{phase:'Live',checked:false,measured:false}}});
    expect(hidden.timeline[7]?.answer).toBe('0 · hidden style');
    expect(hidden.won).toBe(false);
    for(const change of [seq(['renameView',0],['renameView',2]),seq(['showView',0],['showView',1])]){
      const changed=run(program.id,[...program.solution.slice(0,6),...change,...program.solution.slice(6)]);
      expect(changed.won).toBe(false);
    }
    for(const omit of [2,3,4,5,6,7])expect(run(program.id,program.solution.filter((_,i)=>i!==omit)).won).toBe(false);
  });
  it('keeps the class live on an early release and stops stale or missing handle use',()=>{
    const sample=example('windows-ui');
    const active=sample.solution.slice(0,2);
    const refused=run(sample.id,seq(['newView',0,0],'releaseView'));
    expect(refused.timeline.map(f=>f.answer)).toEqual(['NULL · unknown class','FALSE · class not found']);
    const release=run(sample.id,[...active,...seq('releaseView','destroyView','releaseView')]);
    expect(release.timeline[2]).toMatchObject({kind:'refused',after:{flow:{phase:'Live'}}});
    expect(release.timeline[4]?.after.flow).toMatchObject({phase:'Released'});
    for(const call of seq('destroyView','checkView','measureView',['showView',1],['renameView',2])){
      for(const before of [[],[...active,...seq('destroyView')],sample.solution]){
        const stop=run(sample.id,[...before,call,...seq('releaseView')]);
        expect(stop.timeline).toHaveLength(before.length+1);
        expect(stop.stopped).toBe(true);
        expect(stop.won).toBe(false);
      }
    }
    for(const [x,width] of [320,640,180].entries())for(const [y,height] of [180,360,480].entries()){
      const trial=run(sample.id,[...seq('registerView',['newView',x,y]),...sample.solution.slice(2)]);
      expect(trial.timeline[5]).toMatchObject({answer:'TRUE · (0, 0) to ('+width+', '+height+')',after:{flow:{width,height,read:true}}});
      expect(trial.won).toBe(x===1&&y===1);
    }
  });
  it('feeds each returned DEVINST into the next call and stops at the edge of the branch',()=>{
    const result=run('device-sibling',seq('nodeParent','nodeChild','nodeNext','nodeNext'));
    expect(result.timeline.map(f=>f.after.deviceAt)).toEqual([1,2,3,4]);
    expect(result.won).toBe(true);
    for(const op of ['nodeNext','nodeChild'] as const){
      const boundary=run('device-sibling',seq('nodeNext','nodeNext',op,'nodeParent'));
      expect(boundary.timeline).toHaveLength(3);
      expect(boundary.timeline.at(-1)?.after.deviceAt).toBe(4);
      expect(boundary.won).toBe(false);
    }
  });
  it('requires ownership for every mutex release and accounts for recursive waits',()=>{
    const commands=seq(['pollLock',2],['pollLock',0],['dropLock',0],['dropLock',0],['dropLock',1],['dropLock',1]);
    const result=run('mutexes',commands);
    expect(result.timeline.map(f=>f.after.locks)).toEqual([[1,2,1],[2,2,1],[1,2,1],[0,2,1],[0,1,1],[0,0,1]]);
    expect(result.timeline[0]?.kind).toBe('timeout');
    expect(result.won).toBe(true);
    const refused=run('mutexes',[...commands,...seq(['dropLock',2])]);
    expect(refused.timeline.at(-1)).toMatchObject({kind:'refused',after:{locks:[0,0,1]}});
    expect(refused.won).toBe(false);
    expect(run('mutexes',commands.slice(1)).won).toBe(false);
  });
  it('distinguishes array indices, invalid positions and values at both bounds',()=>{
    const commands=seq('getLow','getHigh',['arrayItem',5],['arrayItem',7]);
    const result=run('arrays',commands);
    expect(result.timeline.map(f=>f.answer)).toEqual(['S_OK · lower bound 5','S_OK · upper bound 7','S_OK · 12','S_OK · 36']);
    expect(result.won).toBe(true);
    for(let index=0;index<=8;index++){
      const frame=run('arrays',seq(['arrayItem',index])).timeline[0];
      expect(frame?.kind).toBe(index<5||index>7?'refused':'success');
    }
  });
  it('measures embedded NULs and refuses both a lost allocation and use after release',()=>{
    for(const n of [1,2,3]){
      const steps=seq(['newText',n],'countText','scanText','freeText');
      const copy=run('bstr',steps);
      expect(copy.timeline[1]?.answer).toBe(n+(n===1?' unit':' units'));
      expect(copy.timeline[2]?.answer).toBe('1 unit');
      expect(copy.won).toBe(n===3);
      expect(run('bstr',[...steps,...seq('countText')]).stopped).toBe(true);
    }
    expect(run('bstr',seq(['newText',1],['newText',2])).timeline.at(-1)?.after.units).toBe(1);
  });
  it('distinguishes a completed taskbar value from a dismissed indicator',()=>{
    const steps=seq(['jobCount',2],'pauseJob','resumeJob',['jobCount',4]);
    const full=run('taskbar',steps);
    expect(full.won).toBe(false);
    expect(full.timeline.at(-1)?.after).toMatchObject({parts:4,progressMode:'Normal'});
    expect(run('taskbar',[...steps,...seq('hideJob')]).won).toBe(true);
    expect(run('taskbar',seq(['jobCount',2],'pauseJob',['jobCount',4])).stopped).toBe(true);
  });
  it('remeasures width and count after each wrapping change',()=>{
    const flow=run('write-wrapping',seq(['setWrap',2],'textMetrics',['setWrap',0],'textMetrics',['setWrap',1],'textMetrics'));
    expect(flow.timeline.filter(f=>f.after.measured).map(f=>f.answer)).toEqual([
      'S_OK · 1 line · 80 DIPs','S_OK · 2 lines · 56 DIPs','S_OK · 3 lines · 32 DIPs',
    ]);
    expect(flow.won).toBe(true);
    expect(run('write-wrapping',seq(['setWrap',1],'textMetrics')).won).toBe(false);
  });
  it('keeps an unread pipe suffix, stops on an empty blocking read and never merges messages',()=>{
    const result=run('pipe-messages',seq(['previewPipe',8],['readPiece',2],['readPiece',8],['readPiece',8],['previewPipe',3],['readPiece',1]));
    expect(result.timeline.map(f=>f.after.fragment)).toEqual(['ATLAS','AT','LAS','MAP','','']);
    expect(result.timeline[0]?.after.pipe).toEqual(['ATLAS','MAP']);
    expect(result.timeline[1]?.after.pipe).toEqual(['LAS','MAP']);
    expect(result.timeline[1]?.answer).toContain('ERROR_MORE_DATA');
    expect(result.timeline[2]?.after.pipe).toEqual(['MAP']);
    expect(result.timeline.at(-1)?.kind).toBe('stopped');
    expect(run('pipe-messages',seq(['previewPipe',3],['readPiece',3],['readPiece',7],['previewPipe',8])).won).toBe(true);
  });
  it('distinguishes an empty TLS slot from an unowned index and checks errors immediately',()=>{
    const result=run('tls',seq('slotRead','slotError',['slotSet',2],'slotRead','slotFree','slotRead'));
    expect(result.timeline[0]?.answer).toBe('NULL');
    expect(result.timeline[1]?.answer).toContain('ERROR_SUCCESS');
    expect(result.timeline[3]?.answer).toBe('B');
    expect(result.timeline[4]?.after.freed).toBe(true);
    expect(result.stopped).toBe(true);
    expect(result.won).toBe(false);
    expect(run('tls',seq('slotRead',['slotSet',1],'slotError')).stopped).toBe(true);
    expect(run('tls',seq(['slotSet',1],'slotRead','slotError',['slotSet',2],'slotRead','slotFree')).won).toBe(false);
  });
  it('preserves counts and interface ownership for partial WMI batches',()=>{
    const rows=run('wmi-results',seq(['batchNext',2],['releaseRow',1],['releaseRow',0],['batchNext',2],['releaseRow',0]));
    expect(rows.won).toBe(true);
    expect(rows.timeline[3]?.answer).toContain('WBEM_S_FALSE');
    expect(rows.timeline[3]?.after.held).toEqual(['C']);
    expect(rows.timeline[4]?.after.held).toEqual(['']);
    expect(run('wmi-results',seq(['batchNext',1],['batchNext',3])).stopped).toBe(true);
    expect(run('wmi-results',seq(['batchNext',2],['releaseRow',0],['releaseRow',0])).stopped).toBe(true);
    expect(run('wmi-results',seq(['batchNext',3],['releaseRow',0],['releaseRow',1],['releaseRow',2],['batchNext',3]))
      .timeline.at(-1)?.after.held).toEqual([]);
  });
  it('requires ownership for each COM release including after the original is released',()=>{
    const missing=run('interfaces',seq(['getView',1],'dropView'));
    expect(missing.timeline[0]?.answer).toContain('E_NOINTERFACE');
    expect(missing.stopped).toBe(true);
    const result=run('interfaces',seq(['getView',0],'keepView','dropOriginal','dropView','dropView'));
    expect(result.timeline.map(f=>[f.after.original,f.after.views])).toEqual([[true,1],[true,2],[false,2],[false,1],[false,0]]);
    expect(result.won).toBe(true);
    expect(run('interfaces',seq(['getView',0],['getView',0])).stopped).toBe(true);
    expect(run('interfaces',seq('dropOriginal','dropOriginal')).stopped).toBe(true);
  });
  it('unites the dirty rectangles, validates them on BeginPaint and releases the clip on EndPaint',()=>{
    const result=run('painting',seq(['markRect',1],['markRect',0],'readBounds','openPaint','readBounds','closePaint'));
    expect(result.won).toBe(true);
    expect(result.timeline.map(f=>[f.after.pending,f.after.clip])).toEqual([[2,0],[3,0],[3,0],[0,3],[0,3],[0,0]]);
    expect(result.timeline[2]?.answer).toContain('(10, 12) to (100, 52)');
    expect(result.timeline[4]?.answer).toContain('FALSE');
    expect(run('painting',seq('openPaint')).stopped).toBe(true);
    expect(run('painting',seq('closePaint')).stopped).toBe(true);
  });
  it('requires a baseline and displays a rate over the latest two sampled times',()=>{
    const result=run('counter-format',seq('takeSample','takeSample','showRate','takeSample','showRate'));
    expect(result.won).toBe(true);
    expect(result.timeline.map(f=>f.after.rate)).toEqual([0,0,12,0,3]);
    expect(run('counter-format',seq('takeSample','showRate')).stopped).toBe(true);
    expect(run('counter-format',seq('takeSample','takeSample','takeSample','takeSample')).stopped).toBe(true);
    expect(run('counter-format',seq('takeSample','takeSample','takeSample','showRate')).won).toBe(false);
  });
  it('returns an unread audio packet, consumes whole packets and checks the empty case',()=>{
    const path='capture-packets';
    const a=run(path,seq('acquirePacket',['releasePacket',0],'acquirePacket',['releasePacket',4],'packetCount'));
    expect(a.won).toBe(true);
    expect(a.timeline.map(f=>[f.after.packet,f.after.borrowed])).toEqual([[0,4],[0,0],[0,4],[1,0],[1,0]]);
    const drain=run(path,seq('acquirePacket',['releasePacket',4],'acquirePacket',['releasePacket',2],'acquirePacket'));
    expect(drain.timeline.at(-1)).toMatchObject({answer:'AUDCLNT_S_BUFFER_EMPTY',after:{borrowed:0,packet:2}});
    for(const bad of seq('acquirePacket','packetCount',['releasePacket',1],['releasePacket',3])){
      const error=run(path,[...seq('acquirePacket'),bad]);
      expect(error.stopped).toBe(true);
      expect(error.timeline.at(-1)?.before).toEqual(error.timeline.at(-1)?.after);
    }
  });
  it('preserves print job boundaries and distinguishes the text on each page',()=>{
    const path='print-document';
    const commands=example(path).solution;
    expect(run(path,commands).timeline.at(-1)?.after.printed).toEqual(['Atlas','Notes']);
    const swapped=commands.map(c=>c.op==='pageLabel'?{...c,args:[1-(c.args[0]??0)]}:c);
    expect(run(path,swapped)).toMatchObject({won:false,stopped:false});
    for(const lines of [seq('openPage'),seq('beginDoc','beginDoc'),seq('beginDoc','openPage','closePage'),
      seq('beginDoc','openPage','finishDoc'),seq('beginDoc',['pageLabel',1])]){
      expect(run(path,lines)).toMatchObject({won:false,stopped:true});
    }
  });
  it('tracks the queried heap pair and invalidates it on replacement',()=>{
    const a=seq(['allocB',8],['allocA',4],'sizeA','sizeB','freeB','freeA');
    expect(run('heaps',a).won).toBe(true);
    expect(run('heaps',[...a.slice(0,5),...seq(['allocB',8],'freeA','freeB')]).won).toBe(false);
    expect(run('heaps',[...a,...seq('sizeB')])).toMatchObject({stopped:true,won:false});
    expect(run('heaps',seq(['allocA',4],['allocA',5]))).toMatchObject({stopped:true});
    expect(run('heaps',seq(['allocA',4],'sizeA',['allocB',8],'sizeB','freeA','freeB')).won).toBe(false);
  });
  it('balances recursive entries and stops before leaving an unowned section',()=>{
    const sequence=example('critical').solution;
    const lab=run('critical',sequence);
    expect(lab.timeline.map(frame=>frame.after.nesting)).toEqual([1,2,3,2,1,0]);
    expect(run('critical',[...sequence,...seq('leaveLock')])).toMatchObject({stopped:true,won:false});
    expect(run('critical',sequence.slice(0,5))).toMatchObject({stopped:false,won:false});
  });
  it('counts matching pages forward and requires a genuine decommit on page 3',()=>{
    for(let bits=0;bits<16;bits++){
      const pages=[0,1,2,3].map(page=>!!(bits&(1<<page)));
      const prepare=pages.flatMap((set,i)=>set?seq(['commitPage',i]):[]);
      for(const from of [0,1,2,3]){
        const r=run('regions',[...prepare,...seq(['readPage',from])]);
        const remaining=pages.slice(from);
        const other=remaining.findIndex(state=>state!==pages[from]);
        expect(r.timeline.at(-1)?.after).toMatchObject({pages,span:other<0?remaining.length:other,fromPage:from});
        expect(r.won).toBe(false);
      }
    }
    const sample=run('regions',example('regions').solution);
    expect(sample.timeline.at(-1)?.answer).toBe('MEM_COMMIT · 8192 bytes');
    expect(sample.timeline.at(2)?.after.pages[3]).toBe(true);
  });
  it('keeps the original key separate from its posted character',()=>{
    const lab=run('keyboard',example('keyboard').solution);
    expect(lab.timeline[1]?.after).toMatchObject({posted:'WM_CHAR',currentMessage:'WM_KEYDOWN',typed:''});
    expect(lab.timeline[2]?.after).toMatchObject({posted:'WM_CHAR',currentMessage:'Empty',handled:['WM_KEYDOWN']});
    expect(lab.timeline.at(-1)?.after).toMatchObject({posted:'Empty',typed:'a',handled:['WM_KEYDOWN','WM_CHAR']});
    expect(run('keyboard',seq('getPosted','translateKey','getPosted')).stopped).toBe(true);
    expect(run('keyboard',seq('getPosted','sendPosted','getPosted')).timeline.at(-1)?.answer).toContain('FALSE');
  });
  it('indexes every challenge by title and call and returns its own topic only once',()=>{
    for(const program of data.programs){
      for(const phrase of [program.title,...program.calls.map(c=>c.name),'Multi-call labs']){
        const lookup=search(atlas,phrase);
        if(lookup.status!=='ready')throw new Error(phrase);
        const hits=lookup.results.filter(entry=>entry.kind==='program'&&entry.id==='workflow.'+program.id);
        expect(hits,phrase).toHaveLength(1);
        expect(hits[0]).toMatchObject({title:program.title,category:'Multi-call labs'});
      }
    }
  });
  it('maps every valid literal and starter to one sequence across the five languages',()=>{
    for(const lab of data.programs){
      for(const language of labLanguages){
        for(const call of lab.calls){
          const args=call.fields.reduce<number[][]>((sets,{min,max})=>sets.flatMap(values=>
            Array.from({length:max-min+1},(_,i)=>[...values,min+i])),[[]]);
          for(const values of args){
            const reading=readProgram(lab,language,statement(call,language,values));
            expect(reading).toMatchObject({ok:true,ir:{id:lab.id,commands:[{op:call.op,args:values}]}});
            const {text,marks}=compareStatement(call,language,values);
            expect(marks.map(m=>text.slice(m.start,m.end))).toEqual([call.name,...values.map(String)]);
          }
          for(const [i,field] of call.fields.entries()){
            for(const literal of [field.min-1,field.max+1,0.5]){
              const bad=statement(call,language,call.fields.map((f,n)=>i===n?literal:f.value));
              expect(readProgram(lab,language,bad).ok).toBe(false);
            }
          }
        }
        for(const sample of ['starter','solution'] as const){
          const text=listing(lab,language,lab[sample]);
          const r=runProgram(lab,language,text,digest);
          if(!r.ok)throw new Error(r.error.message);
          expect(r.won).toBe(sample==='solution');
          expect(r.timeline).toHaveLength(lab[sample].length);
          expect(r.key).toBe(run(lab.id,lab[sample]).key);
          const spaced='\r\n  '+text.replaceAll('\n',' \r\n\t')+'\t\r\n';
          const again=runProgram(lab,language,spaced,digest);
          if(!again.ok)throw new Error(again.error.message);
          expect(again.key).toBe(r.key);
          expect(again.timeline.map(({range})=>spaced.slice(range.start,range.end))).toEqual(text.split('\n'));
          expect(again.timeline[0]?.range).toMatchObject({line:2,column:3,start:4});
          for(const [index,f] of r.timeline.entries())if(index>0)expect(f.before).toEqual(r.timeline[index-1]?.after);
        }
      }
    }
  });
  it('rejects the entire input before evaluating any line and bounds length and ambiguity',()=>{
    const lab=example('windows');
    const line=listing(lab,'python',seq(['seek',9]));
    const other=listing(example('com'),'python',seq('sta'));
    for(const text of [other,'','\n\t',line+'\r ',line+';'+other,'# '+line,line+' # comment',
      line.replace('[9]','[09]'),line.replace('[9]','[7+2]'),line.replace('[9]','[９]'),line+'\u0000']){
      const r=runProgram(lab,'python',line+'\n'+text+'\nunknown',digest);
      expect(r.ok).toBe(false);
      expect(r).not.toHaveProperty('timeline');
      if(!r.ok&&text.trim())expect(r.error.line).toBe(2);
    }
    const check=(text:string,code:string)=>expect(readProgram(lab,'python',text)).toMatchObject({ok:false,error:{code}});
    check('\n\t','EMPTY');check('é'.repeat(8193),'SIZE');
    check('\n'.repeat(48)+line,'LINES');
    check((line+'\n').repeat(17),'LIMIT');
    expect(readProgram(lab,'python',(line+'\n').repeat(16)).ok).toBe(true);
    expect(readProgram({...lab,calls:[...lab.calls,...lab.calls]},'python',line)).toMatchObject({ok:false,error:{code:'AMBIGUOUS'}});
  });
  it('limits the full source before accepting any commands and keeps language-specific ranges',()=>{
    const p=example('registry-enumeration');
    const repeated=Array.from({length:12},()=>({op:'keyInfo' as const,args:[]}));
    const c=listing(p,'c',repeated);
    expect(readProgram(p,'c',c)).toMatchObject({ok:true});
    const long=listing(p,'powershell',repeated);
    expect(runProgram(p,'powershell',long,digest)).toMatchObject({ok:false,error:{code:'TOKENS',line:10}});
    expect(readProgram(p,'c','('.repeat(17))).toMatchObject({ok:false,error:{code:'DEPTH',column:17}});
    const single=listing(p,'c',repeated.slice(0,1));
    expect(readProgram(p,'c',single+'\n'.repeat(47))).toMatchObject({ok:true});
    expect(readProgram(p,'c',single+'\n'.repeat(48))).toMatchObject({ok:false,error:{code:'LINES',line:49}});
  });
  it('advances using returned bytes and supports reading at EOF',()=>{
    const r=run('windows',seq(['read',9],['read',12],['read',1]));
    expect(r.timeline.map(f=>[f.after.offset,f.after.bytes])).toEqual([[9,'MICROSOFT'],[12,'ICA'],[12,'']]);
    expect(r.won).toBe(true);
    expect(run('windows',seq(['seek',12],['read',2])).won).toBe(false);
  });
  it('keeps signals independent and consumes an automatic event even after repeated sets',()=>{
    const r=run('events',seq('signalManual','signalAuto','signalAuto','checkManual','checkManual','checkAuto','checkAuto'));
    expect(r.timeline.slice(-4).map(f=>f.kind)).toEqual(['success','success','success','timeout']);
    expect(r.timeline.at(-1)?.after).toMatchObject({manual:true,automatic:false});
    expect(r.won).toBe(true);
    expect(run('events',seq('signalManual','resetManual','checkManual')).timeline.at(-1)?.kind).toBe('timeout');
  });
  it('preserves the count after a failed release and requires avoiding rejected releases',()=>{
    const r=run('semaphores',seq(['release',2],'take','take','take',['release',3]));
    expect(r.timeline.map(f=>f.after.permits)).toEqual([2,1,0,0,3]);
    expect(r.won).toBe(false);
    expect(run('semaphores',seq('take','take','take',['release',2],['release',1])).won).toBe(true);
  });
  it('requires one cleanup per success, including S_FALSE, and stops before an extra cleanup',()=>{
    const r=run('com',seq('mta','mta','sta','leave','leave','leave','sta'));
    expect(r.timeline.map(f=>f.after.depth)).toEqual([1,2,2,1,0,0]);
    expect(r.timeline.slice(0,3).map(f=>f.answer)).toEqual(['S_OK','S_FALSE','RPC_E_CHANGED_MODE']);
    expect(r).toMatchObject({stopped:true,won:false});
    expect(run('com',seq('mta','sta','leave')).won).toBe(false);
  });
  it('requires a connected nonzero-area triangle with the pen back at the starting corner',()=>{
    expect(run('text',seq(['line',1,1],['line',0,2],['line',0,0],'position')).won).toBe(true);
    expect(run('text',seq(['line',1,1],['line',2,2],['line',0,0],'position')).won).toBe(false);
    expect(run('text',seq(['line',1,1],['move',1,2],['line',0,2],['line',0,0],'position')).won).toBe(false);
  });
  it('peeks do not consume records and an empty read never returns a fictional success',()=>{
    const r=run('console-read',seq(['peek',4],['pop',4],['peek',1],['pop',1],'count'));
    expect(r.timeline.map(f=>f.after.queue)).toEqual([0,3,3,3]);
    expect(r.timeline.map(f=>f.kind)).toEqual(['partial','partial','partial','stopped']);
    expect(r.stopped).toBe(true);
  });
  it('checks source, scope, arity, range, operation identity and solutions during content compilation',()=>{
    const a=example('windows');
    const call=a.calls[0] as Program['calls'][number];
    for(const patch of [{name:'ReadFile'},{component:'missing'},{sources:['bad']},{op:'take' as const},{fields:[]},
      {fields:call.fields.map(f=>({...f,max:f.max-1}))},{templates:{...call.templates,c:'FakeFunction();'}}]){
      const lab={...a,calls:[{...call,...patch},...a.calls.slice(1)]};
      expect(()=>checkPrograms({...data,programs:data.programs.map(p=>p.id===lab.id?lab:p)},atlas.directory.slices)).toThrow(/Program lab/);
    }
    expect(()=>checkPrograms({...data,programs:[{...a,solution:a.starter}]},atlas.directory.slices)).toThrow(/solution/);
  });
  it('keeps a goal tied to its original topic even when its nodes are shared',()=>{
    const lab=example('windows');
    expect(()=>checkPrograms({...data,programs:[{...lab,id:'native'}]},atlas.directory.slices)).toThrow(/topic/);
    expect(()=>checkPrograms({...data,programs:[{...lab,id:'pipe-messages'}]},atlas.directory.slices)).toThrow(/topic/);
  });
  it('awards only verified goals and serializes no program inputs, edits or results',()=>{
    const file=example('windows');
    const edit=(text:string)=>({type:'program-edit',id:file.id,text,language:'python'} as const);
    const check={type:'program-check',id:file.id} as const;
    const starter=reduce(atlas,start(atlas),edit(listing(file,'python',file.starter)));
    expect(hasDraft(atlas,starter)).toBe(false);
    expect(reduce(atlas,starter,check).study.programGoals).toBeUndefined();
    const invalid=reduce(atlas,starter,edit('private-text'));
    expect(hasDraft(atlas,invalid)).toBe(true);
    expect(reduce(atlas,invalid,check)).toBe(invalid);
    expect(reduce(atlas,invalid,edit('x'.repeat(16385)))).toBe(invalid);
    const solved=reduce(atlas,reduce(atlas,invalid,edit(listing(file,'python',file.solution))),check);
    expect(solved.study.programGoals).toEqual({'workflow.windows':true});
    const saved={schemaVersion:2,catalogVersion:data.version,revision:2,packId:manifest.pack.packId,packVersion:manifest.pack.version,
      packDigest:manifest.digest,digest,updatedAt:'2026-12-20T04:00:00.000Z',study:solved.study};
    const serialized=JSON.stringify(saved);
    expect(serialized).not.toMatch(/private-text|kernel32\.|MICROSOFTICA|SetFilePointerEx/);
    expect(readImport(atlas,serialized)).toMatchObject({ok:true,value:saved});
    expect(readImport(atlas,JSON.stringify({...saved,study:{...saved.study,programGoals:{'workflow.file-open':true}}}))).toMatchObject({ok:false});
    expect(reduce(atlas,solved,{type:'restore',study:solved.study}).programDrafts).toEqual({});
  });
});

describe('comparing multi-call runs in one tab',()=>{
  const file=example('windows');
  const body=listing(file,'python',file.starter);
  const pick=(program:Program,commands:Instruction[],lang:'python'|'rust'='python')=>{
    const t=programTakes(program,lang,listing(program,lang,commands),digest,[])[0];
    if(!t?.draft)throw Error('Missing editable run');
    return t;
  };
  it('preserves ordinal positions, including calls after an early stop',()=>{
    const com=example('com');
    const bad=pick(com,seq('leave','sta','leave'));
    const ok=pick(com,seq('sta','sta','leave'));
    const rows=alignRuns(com,bad,ok);
    expect(rows.map(row=>row.changes)).toEqual([['call','output','state'],['reach'],['reach']]);
    expect(rows[2]?.left?.command.op).toBe('leave');
    expect(rows[2]?.left?.frame).toBeUndefined();
    expect(rows[2]?.caption).toContain('Only B reached');
    const empty=alignRuns(com,bad,pick(com,seq('leave')))[2];
    expect(empty?.changes).toEqual(['call']);
    expect(empty?.caption).toContain('Only A has');
  });
  it('explains why an identical read sees different data after a change to the first count',()=>{
    const base=pick(file,file.starter);
    const trial=tryChange(file,base,digest,0,{op:'read',args:[3]});
    if(!trial?.ok)throw Error('Experiment failed');
    const rows=alignRuns(file,base,trial.take);
    expect(rows[0]?.changes).toEqual(['input','output','state']);
    expect(rows[1]?.changes).toEqual(['output','state']);
    expect(rows[1]?.caption).toContain('Same call and inputs');
    expect(rows[1]?.left?.frame?.answer).toContain('SOFT');
    expect(rows[1]?.right?.frame?.answer).toContain('ROSO');
    expect(base.run.ir.commands).toEqual(file.starter);
    expect(tryChange(file,base,digest,20,{op:'read',args:[3]})).toBeUndefined();
    expect(tryChange(file,base,digest,0,{op:'read',args:[99]})?.ok).toBe(false);
    const paired=alignRuns(file,pick(file,seq(['seek',6],['read',3],['seek',0])),
      pick(file,seq(['seek',3],['read',3],['seek',0])));
    expect(paired[2]?.changes).toEqual(['state']);
  });
  it('never attributes a syntax difference or whitespace to the simulated state',()=>{
    for(const p of data.programs){
      const base=pick(p,p.starter,'rust');
      for(const lang of labLanguages){
        const listingText='\n   '+listing(p,lang,p.starter).replaceAll('\n','\n\n  ');
        const takes=programTakes(p,lang,listingText,digest,[{language:'rust',commands:p.solution}]);
        const {left,right}=defaultPair(takes);
        if(!right||!left)throw Error(p.id);
        expect(left.name).toBe('Last run');
        expect(right.draft).toBe(true);
        expect(right.run.timeline[0]?.range.line).toBe(2);
        expect(alignRuns(p,base,right).every(r=>r.changes.length===0)).toBe(true);
        const rows=alignRuns(p,left,right);
        expect(rows).toHaveLength(Math.max(p.solution.length,p.starter.length));
        expect(rows.some(r=>r.changes.length>0)).toBe(true);
        expect(rows.every(r=>r.caption.length>0)).toBe(true);
      }
    }
  });
  it('remembers eight distinct simulations, without exporting text, snapshots or commands',()=>{
    const fresh=start(atlas);
    const run={type:'program-check',id:file.id,language:'python'} as const;
    let progress=reduce(atlas,fresh,run);
    expect(progress.study).toBe(fresh.study);
    expect(progress.labRuns.windows).toEqual([{language:'python',commands:file.starter}]);
    const edit=(text:string)=>({type:'program-edit',id:file.id,text,language:'python'} as const);
    for(let n=0;n<11;n++){
      const text='   '+listing(file,'python',seq(['seek',n]));
      progress=reduce(atlas,reduce(atlas,progress,edit(text)),run);
    }
    expect(progress.labRuns.windows?.length).toBe(savedRunCount);
    expect(progress.labRuns.windows?.at(-1)?.commands).toEqual(seq(['seek',3]));
    expect(reduce(atlas,progress,run)).toBe(progress);
    const repeat=reduce(atlas,reduce(atlas,progress,edit(listing(file,'python',seq(['seek',5])))),run);
    expect(repeat.labRuns.windows?.[0]?.commands).toEqual(seq(['seek',5]));
    expect(repeat.labRuns.windows?.length).toBe(savedRunCount);
    expect(repeat.study).toBe(fresh.study);
    expect(JSON.stringify(repeat.labRuns)).not.toMatch(/kernel32|text|snapshot|offset|TRUE|won/);
    const cleared=reduce(atlas,repeat,{type:'clear-lab-runs',id:file.id});
    expect(cleared.labRuns).toEqual({});
    expect(cleared.programDrafts).toBe(repeat.programDrafts);
    expect(reduce(atlas,repeat,{type:'restore',study:repeat.study}).labRuns).toEqual({});
  });
  it('omits invalid drafts and keeps comparison and history out of the goal path',()=>{
    const held=[{language:'python' as const,commands:file.solution}];
    const plain=programTakes(file,'python','bad',digest,[]);
    expect(defaultPair(plain).right?.name).toBe('Starter');
    const recent=programTakes(file,'python','bad',digest,held);
    expect(recent.some(t=>t.draft)).toBe(false);
    expect(defaultPair(recent).right?.name).toBe('Last run');
    const good=programTakes(file,'python',body,digest,[{language:'python',commands:file.starter}]);
    expect(defaultPair(good).left?.name).toBe('Starter');
  });
});
