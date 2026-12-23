import {describe,expect,it} from 'vitest';
import {catalogIdentity,windowsCatalog} from '../../src/adapters/content/windows.ts';
import {CatalogSchema,labLanguages,type Operation,type Instruction} from '../../src/domain/content/catalog-schema.ts';
import {listing,runProgram} from '../../src/domain/simulation/program.ts';
import {watchPath} from '../../src/application/program-watch.ts';

const catalog=CatalogSchema.parse(windowsCatalog);
const seq=(...steps:(Operation|[Operation,...number[]])[]):Instruction[]=>steps.map(s=>
  typeof s==='string'?{op:s,args:[]}:{op:s[0],args:s.slice(1) as number[]});
const labs=['caching','memory','registry','stream-reads'] as const;
function simulate(id:typeof labs[number],commands?:Instruction[],language:typeof labLanguages[number]='c'){
  const p=catalog.programs.find(lab=>lab.id===id);
  if(!p)throw Error(id);
  const text=listing(p,language,commands??p.solution);
  const run=runProgram(p,language,text,catalogIdentity.digest);
  if(!run.ok)throw Error(run.error.message);
  const path=watchPath(p,run);
  const watch=Object.fromEntries(path.fields.map(field=>[field.name,field.steps]));
  return {...run,watch,answers:run.timeline.map(f=>f.answer),changes:run.timeline.map(f=>f.after.flow)};
}
describe('Resource lifetime in the Windows labs',()=>{
  for(const lab of labs)it('preserves every state and watch across translations of '+lab,()=>{
    const base=simulate(lab);
    for(const language of labLanguages){
      const run=simulate(lab,undefined,language);
      expect(run.watch).toEqual(base.watch);
      expect(run.changes).toEqual(base.changes);
      expect(run.answers).toEqual(base.answers);
      expect(run.won).toBe(true);
      expect(run.stopped).toBe(false);
      expect(run.timeline.at(-1)?.after.flow).toMatchObject({phase:lab==='memory'?'Released':'Closed'});
    }
  });
  it('keeps the first viewer, reports a short read, then confirms the end with a separate call',()=>{
    const r=simulate('caching');
    expect(r.watch['Reader count']).toEqual(['1','1','2','2','2','2','1']);
    expect(r.watch['File offset']).toEqual(['—','—','0','3','5','5','—']);
    expect(r.watch['End confirmed']).toEqual(['No','No','No','No','No','Yes','Yes']);
    expect(r.timeline.map(f=>f.kind)).toEqual(['refused','success','success','partial','success','success']);
    expect(r.answers[0]).toContain('ERROR_SHARING_VIOLATION');
    expect(r.answers.slice(2,5)).toEqual(['TRUE · 3 of 3 B · ATL','TRUE · 2 of 4 B · AS','TRUE · 0 bytes · end of file']);
    const full=simulate('caching',seq(['openBook',0],['openBook',1],['readBook',5],'closeBook'));
    expect(full.won).toBe(false);
    expect(full.changes.at(-1)).toMatchObject({phase:'Closed',eof:false});
    const retry=simulate('caching',seq(['openBook',0],['openBook',1],['readBook',5],['readBook',2],
      'closeBook',['openBook',1],['readBook',1],'closeBook'));
    expect(retry.won).toBe(false);
    expect(retry.changes.at(-1)).toMatchObject({retried:false,offset:1,eof:false,chunk:'A'});
  });
  it('queries forward, keeps a split reservation and frees the whole allocation',()=>{
    const r=simulate('memory');
    expect(r.watch['Page 1']).toEqual(['Free','Reserved','Reserved','Committed','Committed','Reserved','Reserved','Free']);
    expect(r.watch.RegionSize).toEqual(['—','—','—','—','8192 B','—','4096 B','—']);
    expect(r.watch['Committed bytes']).toEqual(['0','0','4096','8192','8192','4096','4096','0']);
    const query=simulate('memory',seq('reservePair',['inspectPage',0],['commitOne',1],['commitOne',1],
      ['commitOne',0],['inspectPage',1],['dropOne',1],['dropOne',1],['inspectPage',0],'releasePair'));
    expect(query.answers[1]).toBe('MEM_RESERVE · 8 KiB');
    expect(query.answers[5]).toBe('MEM_COMMIT · 4 KiB');
    expect(query.answers[8]).toBe('MEM_COMMIT · 4 KiB');
    expect(query.stopped).toBe(false);
    expect(query.won).toBe(false);
    const modified=simulate('memory',seq('reservePair',['commitOne',0],['commitOne',1],['inspectPage',0],
      ['dropOne',1],['inspectPage',0],['commitOne',1],'releasePair'));
    expect(modified.won).toBe(false);
  });
  it('makes the required DWORD size available without promising usable data',()=>{
    for(const capacity of [1,2,3]){
      const r=simulate('registry',seq('openSetting',['readSetting',capacity],'sizeSetting',['readSetting',4],['readSetting',4],'closeSetting'));
      expect(r.watch['Offered bytes']).toEqual(['—','—',String(capacity),'—','4','4','4']);
      expect(r.watch['Size returned']).toEqual(['—','—','4','4','4','4','4']);
      expect(r.watch['Buffer contents']).toEqual(['Empty','Empty','Unknown','Unknown','125','125','125']);
      expect(r.answers[1]).toContain('ERROR_MORE_DATA');
      expect(r.won).toBe(capacity===2);
    }
    const lost=simulate('registry',seq('openSetting',['readSetting',2],['readSetting',4],['readSetting',3],'closeSetting'));
    expect(lost.changes.at(-1)).toMatchObject({phase:'Closed',data:'Undefined'});
    expect(lost.won).toBe(false);
  });
  it('distinguishes peeking from a consuming read and the final zero from a short result',()=>{
    const r=simulate('stream-reads');
    expect(r.watch['Waiting bytes']).toEqual(['5','5','2','0','0','—']);
    expect(r.watch['Last result']).toEqual(['—','AT','ATL','AS','0 B','0 B']);
    expect(r.watch['Consuming reads']).toEqual(['0','0','1','2','2','2']);
    expect(r.watch['Data consumed']).toEqual(['Empty','Empty','ATL','ATLAS','ATLAS','ATLAS']);
    const early=simulate('stream-reads',seq(['receiveWord',2,1],['receiveWord',2,1],['receiveWord',4,0],['receiveWord',3,0],'endStream'));
    expect(early.answers[0]).toBe(early.answers[1]);
    expect(early.changes[3]).toMatchObject({phase:'Drained',received:'ATLAS',chunk:'S',reads:2});
    expect(early.won).toBe(false);
  });
  it('stops before invalid use and retains the last valid state',()=>{
    const examples:[typeof labs[number],Instruction[]][]=[
      ['caching',seq(['openBook',0],['readBook',1],'closeBook')],
      ['caching',seq(['openBook',1],['openBook',1])],
      ['memory',seq('reservePair','reservePair')],
      ['memory',seq('reservePair','releasePair',['inspectPage',0])],
      ['registry',seq('openSetting','openSetting')],
      ['registry',seq('openSetting','closeSetting',['readSetting',4])],
      ['stream-reads',seq('endStream',['receiveWord',1,0])],
      ...labs.map(id=>[id,[...simulate(id).ir.commands,...simulate(id).ir.commands.slice(-1)]] as [typeof labs[number],Instruction[]]),
    ];
    for(const [lab,steps] of examples){
      const r=simulate(lab,steps);
      const last=r.timeline.at(-1);
      expect(last?.kind).toBe('stopped');
      expect(last?.before.flow).toEqual(last?.after.flow);
      expect([r.won,r.stopped]).toEqual([false,true]);
    }
  });
});
