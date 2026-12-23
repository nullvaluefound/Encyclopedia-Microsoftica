import {describe, expect, it} from 'vitest';
import { cases, clearCount, idleStatus, plans } from '../../src/domain/energy-model.ts';
import { jobList, locateInk, printRuns, sheet, snapshots, submission } from '../../src/domain/print-model.ts';
import { bounds, cycleTicks, identityMatch, illustrationIssue, probes, sample, treeLevels, type Area } from '../../src/domain/illustration.ts';
import { CatalogSchema } from '../../src/domain/content/catalog-schema.ts';
import { activity, audioStatus, bitmapPixel, mediaInterval, mixSize, packetSets, packetSize, strideValues } from '../../src/domain/media-model.ts';
import { affinity, bindingPhases, modes, visualChildren, widths } from '../../src/domain/control-model.ts';
import { windowsCatalog } from '../../src/adapters/content/windows.ts';
import { pipeReads,copyDecision,mailStats } from '../../src/domain/message-model.ts';
import { boundaryProbes, locateByte, matchingRun, rangeLayout } from '../../src/domain/page-range.ts';

describe('Local messages',()=>{
  it('never merges the second write into a message read or loses a partial transfer',()=>{
    for(const size of [0,1.5,9])expect(pipeReads(size)).toEqual([]);
    for(let i=1;i<=8;i++){
      const reads=pipeReads(i),stream=pipeReads(i,true);
      expect(reads.map(r=>r.text).join('')).toBe('HELLOOK');
      expect(stream.map(r=>r.text).join('')).toBe('HELLOOK');
      expect(reads.some(r=>r.start===5)).toBe(true);
      expect(reads[0]?.text).toBe('HELLO'.slice(0,i));
      expect(reads[0]?.partial).toBe(i<5);
      expect(stream.some(r=>r.partial)).toBe(false);
      expect(stream.length).toBe(Math.ceil(7/i));
      for(const read of reads){
        expect(read.partial).toBe(![5,7].includes(read.start+read.text.length));
        expect(read.waiting.join('')).toBe('HELLOOK'.slice(read.start+read.text.length));
      }
    }
    expect(mailStats([7]).output).toBe('7 bytes next · count 1');
    expect(copyDecision(2).accepted).toBe(false);
    expect(illustrationIssue({kind:'communication',scene:'identity',chosen:1},'Layout')).toMatch(/message/);
  });
});

const lessons=CatalogSchema.parse(windowsCatalog).chapters;
const sizes=lessons.filter(c=>c.id==='painting'||c.id==='windows-ui').flatMap(c=>c.lab.options);
const areas=sizes.flatMap(item=>{
  const pic=item.illustration;
  return pic?.kind==='update'||pic?.kind==='client'?[pic]:[];
});
describe('Illustrated lab results',()=>{
  it('requires a consistent published illustration, text fallback and independent choices',()=>{
    expect(areas).toHaveLength(6);
    let count=0;
    for(const {lab} of lessons){
      const kind=lab.options[0]?.illustration?.kind;
      if(!kind)continue;
      count++;
      for(const item of lab.options) {
        const pic=item.illustration;
        if(!pic)throw new Error('Missing '+lab.call+' drawing');
        expect(pic.kind).toBe(kind);
        expect(illustrationIssue(pic,item.output)).toBeUndefined();
        expect(item.diagram?.length).toBeGreaterThan(0);
        if(pic.kind==='tree')expect(treeLevels(pic).flat().length).toBe(pic.items.length);
      }
    }
    expect(count).toBeGreaterThanOrEqual(44);
  });
  it('preserves zero idle timeouts, exact thresholds and balanced request counts',()=>{
    for(const plan of plans)for(const limit of [plan.DC,plan.AC]){
      if(limit){
        expect(idleStatus(limit,limit-1)).toBe('1 s left');
        expect(idleStatus(limit,limit)).toBe('Reached');
        expect(idleStatus(limit,limit+1)).toBe('Reached');
      }else expect(idleStatus(limit,900)).toBe('Disabled');
    }
    for(const item of cases){
      const after=clearCount(item,item.clear);
      expect(after.system+after.display).toBe(item.system+item.display-1);
      const other=item.clear==='system'?'display':'system';
      expect(after[other]).toBe(item[other]);
    }
    expect(clearCount({system:0,display:0},'system')).toEqual({system:0,display:0});
    expect(illustrationIssue({kind:'energy',scene:'notice',chosen:0},'2 · display dimmed')).toMatch(/power/);
  });
  it('classifies every printer column and preserves the single-job page scope',()=>{
    const columns=Array.from({length:sheet.width},(_,i)=>locateInk(i));
    expect(columns.filter(c=>c==='Printable')).toHaveLength(4800);
    expect(columns.slice(149,151)).toEqual(['Left margin','Printable']);
    expect(columns.slice(4949,4951)).toEqual(['Printable','Right margin']);
    expect(locateInk(-1)).toBe('Outside the sheet');
    expect(locateInk(5100)).toBe('Outside the sheet');
    expect(submission(printRuns[0].pages)).toEqual(['StartDocW','StartPage 1','Draw page 1','EndPage 1','StartPage 2','Draw page 2','EndPage 2','EndDoc']);
    expect(submission(printRuns[2].pages)).toEqual(['StartDocW failed']);
    expect(illustrationIssue({kind:'printing',scene:'area',chosen:1},'4800 pixels')).toMatch(/print/);
  });
  it('limits queue iteration to the returned array',()=>{
    const studio=snapshots[0].queue;
    for(let n=1;n<=4;n++)for(let start=0;start<4;start++){
      expect(jobList(start,n)).toHaveLength(Math.min(n,4-start));
      expect(jobList(start,n)[0]).toBe(studio[start]);
    }
    expect(jobList(3,2)).toEqual([104]);
  });
  it('distinguishes all RGB byte positions from inter-row gaps and spare buffer space',()=>{
    for(const stride of strideValues){
      const colors=new Map<number,number>();
      for(let pixel=0;pixel<9;pixel++){
        const first=Math.trunc(pixel/3)*stride+3*(pixel%3);
        for(let byte=0;byte<3;byte++){
          const offset=first+byte;
          colors.set(offset,pixel);
          expect(bitmapPixel(stride,offset)).toMatchObject({kind:'color',first,channel:byte,index:pixel});
        }
      }
      expect(colors.size).toBe(27);
      for(let n=0;n<48;n++){
        if(colors.has(n))continue;
        expect(bitmapPixel(stride,n)?.kind).toBe(n<2*stride?'gap':'unused');
      }
    }
    expect(bitmapPixel(12,-1)).toBeUndefined();
    expect(bitmapPixel(9,48)).toBeUndefined();
    expect(bitmapPixel(8,25)).toBeUndefined();
  });
  it('separates frames, packets, stream activity and unknown timestamps',()=>{
    const times=new Set<number>();
    for(const i of [0,1,2] as const){
      const mix=mixSize(i,120);
      times.add(mix.ms);
      expect(mix.total).toBe(mix.count*480);
      expect(packetSize(packetSets[i]).total).toBe(i===1?0:168);
    }
    expect([...times]).toEqual([2.5]);
    expect(activity.map(v=>audioStatus(v).state)).toEqual(['Active','Inactive','Expired']);
    expect(audioStatus(['Stopped','Released']).state).toBe('Inactive');
    expect(mediaInterval(0,39).phase).toBe('Before');
    expect(mediaInterval(0,40).phase).toBe('Inside');
    expect(mediaInterval(0,80).phase).toBe('After');
    expect(mediaInterval(1,0).phase).toBe('Inside');
    expect(mediaInterval(2,0)).toMatchObject({phase:'Unknown',start:null,end:null});
  });
  it('compares tree projections, units, ownership and directional changes independently',()=>{
    expect(visualChildren(0)).toEqual(['Button','Rectangle']);
    expect(visualChildren(1)).toEqual(['Border']);
    expect(visualChildren(1,true)).toEqual(['Save']);
    expect(visualChildren(3)).toEqual(['Presenter']);
    expect(visualChildren(2)).toEqual([]);
    for(const scale of [100,125,150,200]){
      for(const n of [0,1,2] as const){
        const size=widths(n,scale);
        expect(size.width+2*size.inset).toBe(240);
        expect(size.px/size.slotPx).toBeCloseTo(size.width/240);
      }
    }
    expect(affinity('Background','Form').required).toBe(true);
    expect(affinity('Background','None').reason).toBe('no handle found');
    expect(affinity('UI','Label').reason).toBe('owner thread');
    for(const mode of modes){
      const [start,notify,change]=bindingPhases(mode,'Held');
      expect(start.field).toBe(start.source);
      expect(notify.field).toBe(mode==='OneTime'?'Draft':'Ready');
      expect(change.source).toBe(mode==='TwoWay'?'Held':'Ready');
      expect(change.field).toBe('Held');
    }
    expect(illustrationIssue({kind:'controls',chosen:1,scene:'affinity'},'False')).toMatch(/desktop/);
  });
  it('keeps an object’s name separate from its identity and excludes closing time from every cycle',()=>{
    for(const interval of [15,30,60] as const){
      const ticks=cycleTicks(interval);
      expect(ticks.filter(t=>t.enabled).map(t=>t.minutes)).toEqual(Array.from({length:120/interval},(_,i)=>i*interval));
      expect(ticks.at(-1)).toEqual({time:'04:00',minutes:120,enabled:false});
    }
    const data=lessons.find(c=>c.id==='directory-names')?.lab.options[0]?.illustration;
    if(data?.kind!=='directory')throw Error('Missing directory picture');
    expect(identityMatch(data.samples,0,1)).toEqual({sameObject:true,sameName:false});
    expect(identityMatch(data.samples,0,2)).toEqual({sameObject:false,sameName:true});
    expect(identityMatch(data.samples,1,2)).toEqual({sameObject:false,sameName:false});
    expect(identityMatch(data.samples,1,1)).toEqual({sameObject:true,sameName:true});
  });
  it('accounts for every buffer byte, page boundary and valid probe',()=>{
    for(let length=1;length<=8192;length++){
      const rows=rangeLayout(length);
      if(rows.reduce((sum,row)=>sum+row.count,0)!==length)throw new Error('lost a byte at '+length);
      if(rows.filter(row=>row.count).length!==Math.ceil((4080+length)/4096))throw new Error('bad span at '+length);
      if(rows.some(r=>r.count+r.offset>4096))throw new Error('page overflow at '+length);
      const probes=boundaryProbes(length);
      if(probes[0]?.[0]!==0 || probes.at(-1)?.[0]!==length-1)throw new Error('missing endpoint at '+length);
      for(const [at] of probes){
        const {page,offset}=locateByte(length,at);
        const row=rows[page];
        if(!row||at<row.first||at>=row.end||offset<row.offset||offset>=row.offset+row.count||
          4096*page+offset!==4080+at)throw new Error('misplaced probe at '+length);
      }
    }
    expect(locateByte(17,-10)).toEqual({at:0,page:0,offset:4080});
    expect(locateByte(17,200)).toEqual({at:16,page:1,offset:0});
    expect(locateByte(4113,4112)).toEqual({at:4112,page:2,offset:0});
    expect(Array.from({length:8},(_,i)=>matchingRun(i).count)).toEqual([3,2,1,2,1,3,2,1]);
  });
  it('rejects impossible processor, allocation and memory counters',()=>{
    expect(illustrationIssue({kind:'topology',relation:'core'},'4 records')).toMatch(/topology/);
    expect(illustrationIssue({kind:'processors',scope:'all',sizes:[64,32]},'32 active processors')).toMatch(/processor/);
    expect(illustrationIssue({kind:'reservation',committed:false},'2 pages reserved · 2 committed')).toMatch(/commitment/);
    expect(illustrationIssue({kind:'pools',paged:256,nonpaged:128,field:'total'},'384 pages')).toMatch(/pool/);
    const first={currentMiB:12,peakMiB:24,privateMiB:31};
    expect(illustrationIssue({kind:'residency',chosen:0,captures:[first,{...first,peakMiB:23},first]},'')).toMatch(/peak/);
    expect(illustrationIssue({kind:'residency',chosen:0,captures:[first,first,{...first,currentMiB:48}]},'')).toMatch(/peak/);
  });
  it('distinguishes every pixel in the sample regions from the valid gap',()=>{
    const results=[];
    for(const area of areas){
      for(const point of probes(area)){
        expect(sample(area,point)).toMatchObject({x:point.x,y:point.y});
      }
      if(area.kind!=='update') continue;
      let dirty=0,validGap=0;
      for(let y=0;y<area.height;y++)for(let x=0;x<area.width;x++){
        const value=sample(area,{x,y});
        if(value.inside)dirty++;
        if(value.state==='Inside bounds · valid pixel')validGap++;
      }
      results.push([dirty,validGap]);
    }
    expect(results).toEqual([[1600,0],[3200,2400],[0,0]]);
    expect(bounds([])).toBeUndefined();
  });
  it('checks exclusive edges, mouse rounding and key clamps',()=>{
    for(const area of areas){
      const {width,height}=area;
      expect(sample(area,{x:-6,y:-3})).toMatchObject({x:0,y:0});
      expect(sample(area,{x:width+1,y:height-1})).toMatchObject({x:width,inside:false,state:'Outside the client'});
      expect(sample(area,{x:0,y:height})).toMatchObject({inside:false,state:'Outside the client'});
      if(area.kind==='client'){
        expect(sample(area,{x:width-1,y:height-1})).toMatchObject({inside:true});
        expect(sample(area,{x:2.3,y:7.8})).toMatchObject({x:2,y:8});
      }
    }
  });
  it('rejects impossible drawings and text inconsistent with the coordinates',()=>{
    const invalid:Area={kind:'update',width:50,height:50,tiles:[{left:15,top:0,right:60,bottom:8}]};
    expect(illustrationIssue(invalid,'')).toMatch(/Invalid update/);
    expect(illustrationIssue({...invalid,width:80},'')).toMatch(/bounds/);
    expect(illustrationIssue({kind:'client',width:2,height:4},'last (2, 4)')).toMatch(/client/);
    expect(illustrationIssue({kind:'tree',items:[{name:'parent',parent:0,highlight:true}]},'')).toMatch(/tree/);
    expect(illustrationIssue({kind:'quantity',count:3,total:null,label:'Read',unit:'pages'},'50%')).toMatch(/percentage/);
    expect(illustrationIssue({kind:'schedule',unit:'hours',times:['A','B'],shown:[2]},'')).toMatch(/time/);
  });
});
