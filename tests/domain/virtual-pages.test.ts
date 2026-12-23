import {describe,expect,it} from 'vitest';
import {CatalogSchema} from '../../src/domain/content/catalog-schema.ts';
import {windowsCatalog} from '../../src/adapters/content/windows.ts';
import {addresses,historyLimit,memoryTrace,nextMemory,pageBytes,pageFacts,plan,queryPage,startPages,
  type MemoryFrame,type MemoryOp,type Allocation} from '../../src/domain/simulation/virtual-pages.ts';

function run(a:Allocation,op:MemoryOp,offset=0,size=pageBytes){
  const original=JSON.stringify(a);
  const result=nextMemory(a,{op,offset,size});
  expect(JSON.stringify(a)).toBe(original);
  return result;
}
const start=startPages(4).after;
const reserved=nextMemory(start,{op:'reserve',offset:0,size:1}).after;

describe('An illustrated private allocation',()=>{
  it('matches byte intersection against every page near every edge and rejects malformed spans',()=>{
    const n=8;
    const bytes=n*4096;
    const boundaries=[0,1,2,3,4,5,6,7,8].map(i=>i*4096);
    for(const start of boundaries)for(const d of [-2,-1,0,1]){
      const offset=start+d;
      for(const end of boundaries)for(const shift of [-1,0,1,2]){
        const last=end+shift;
        const size=last-offset+1;
        const expected=offset<0||last>=bytes||last<offset?[]:
          [0,1,2,3,4,5,6,7].filter(i=>offset<4096*(i+1)&&last>=4096*i);
        expect(addresses(n,{offset,size})).toEqual(expected);
      }
    }
    for(const bad of [-1,Infinity,NaN,.25,2**50]){
      expect(addresses(4,{offset:bad,size:1})).toEqual([]);
      expect(addresses(4,{offset:0,size:bad})).toEqual([]);
    }
  });
  it('keeps commit distinct from a first touch, a trim and a second soft fault',()=>{
    const commit=run(reserved,'commit',4095,2);
    expect(commit.changed).toEqual([0,1]);
    expect(pageFacts(commit.after)).toEqual({space:4,used:2,working:0,faults:0});
    const hit=run(commit.after,'touch',4096,1);
    expect(pageFacts(hit.after)).toEqual({space:4,used:2,working:1,faults:1});
    expect(run(hit.after,'touch',4096,1).after).toEqual(hit.after);
    expect(run(hit.after,'commit',4095,2).after).toEqual(hit.after);
    const trim=run(hit.after,'trim',4096,1);
    expect(trim.after.pages[1]).toBe('Trimmed');
    expect(pageFacts(trim.after)).toEqual({space:4,used:2,working:0,faults:1});
    const again=run(trim.after,'touch',4096,1);
    expect(again.body).toContain('transition');
    expect(again.after.faults).toBe(2);
    const drop=run(again.after,'decommit',4096,1);
    expect(drop.after.pages[1]).toBe('Reserved');
    const next=run(drop.after,'commit',4096,1);
    expect(next.after.pages[1]).toBe('Untouched');
    expect(run(next.after,'touch',4096,1).body).toContain('demand-zero');
  });
  it('preserves all pages on a refused access and releases from the original base',()=>{
    const commit=run(reserved,'commit',0,1);
    const rejected=run(commit.after,'touch',4095,2);
    expect(rejected.refused).toBe(true);
    expect(rejected.after).toBe(commit.after);
    expect(run(commit.after,'reserve').refused).toBe(true);
    expect(run(commit.after,'both').refused).toBe(true);
    expect(run(commit.after,'commit',16383,2).refused).toBe(true);
    expect(run(commit.after,'decommit',16383,1).changed).toEqual([]);
    const release=run(commit.after,'release',4095,2);
    expect(release.span).toEqual({offset:0,size:16384});
    expect(release.affected).toEqual([0,1,2,3]);
    expect(release.after).toEqual(start);
    expect(run(start,'commit').refused).toBe(true);
    expect(run(start,'touch').refused).toBe(true);
    expect(run(start,'release').refused).toBe(true);
    expect(run(start,'query').body).toContain('More free addresses');
  });
  it('scans forward through matching attributes even when residency changes within a run',()=>{
    const all=run(start,'both');
    const touched=run(all.after,'touch',4096,2*4096);
    const trimmed=run(touched.after,'trim',4096,1);
    expect(trimmed.after.pages).toEqual(['Untouched','Trimmed','Resident','Untouched']);
    for(const i of [0,1,2,3]){
      expect(queryPage(trimmed.after,i)).toEqual({state:'MEM_COMMIT',first:i,end:4,bytes:4096*(4-i),limited:false,working:i===2});
      const step=run(trimmed.after,'query',i*4096+64,99999);
      expect(step.after).toBe(trimmed.after);
      expect(step.affected).toEqual([0,1,2,3].slice(i));
    }
    const hole=run(trimmed.after,'decommit',8191,2);
    expect(hole.changed).toEqual([1,2]);
    expect(queryPage(hole.after,0)?.bytes).toBe(4096);
    expect(queryPage(hole.after,1)?.bytes).toBe(8192);
    expect(queryPage(hole.after,2)?.bytes).toBe(4096);
    expect(queryPage(hole.after,3)?.bytes).toBe(4096);
    expect(queryPage(hole.after,4)).toBeUndefined();
    expect(queryPage(start,2)?.limited).toBe(true);
  });
  it('matches the page examples and keeps every action attached to a map and source',()=>{
    const c=CatalogSchema.parse(windowsCatalog);
    const verify=(frame:MemoryFrame)=>{
      const row=c.chapters.find(r=>r.id===frame.topic);
      expect(row?.steps.concat(row.extra).flatMap(edge=>[edge.from,edge.to])).toContain(frame.component);
      expect(c.sources[frame.source]?.path).toContain('windows/');
    };
    const cases=[plan('Boundary'),plan('Query'),plan('Residency'),plan('Cleanup'),plan('Cleanup',1),plan('Cleanup',2)];
    for(const data of cases)for(const frame of memoryTrace(data))verify(frame);
    for(const [size,expected] of [[1,1],[2,2],[4098,3]] as const){
      const after=memoryTrace(plan('Boundary',size))[2]?.after;
      expect(after&&pageFacts(after).used).toBe(expected);
    }
    for(const [i,n] of [3,2,1,2,1,3,2,1].entries()){
      expect(memoryTrace(plan('Query',i))[3]?.affected).toHaveLength(n);
    }
    expect(memoryTrace(plan('Cleanup',0))[3]?.after.pages).toEqual(['Resident','Reserved','Reserved','Resident']);
    expect(memoryTrace(plan('Cleanup',1))[3]?.after.pages).toEqual(reserved.pages);
    expect(memoryTrace(plan('Cleanup',2))[3]?.after.pages).toEqual(start.pages);
    const many=plan('Empty');
    many.actions=Array.from({length:400},()=>({op:'query',offset:0,size:1}));
    expect(memoryTrace(many)).toHaveLength(historyLimit+1);
  });
});
