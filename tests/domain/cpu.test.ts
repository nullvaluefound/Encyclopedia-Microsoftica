import {describe,expect,it} from 'vitest';
import {baseWork,dispatchTimeline,firstDifference,maxWake,names,presets,slotCount,totals,type Parameters} from '../../src/domain/simulation/cpu.ts';
import {CatalogSchema} from '../../src/domain/content/catalog-schema.ts';
import {windowsCatalog} from '../../src/adapters/content/windows.ts';

describe('Illustrated thread scheduling',()=>{
  it('rotates peers at the end of a full slice',()=>{
    const rows=dispatchTimeline(presets.Rotate);
    expect(rows.map(t=>t.running[0]).join('')).toBe('AABBCCAABBCCAC');
    expect(rows[1]?.threads.A.left).toBe(1);
    expect(rows[2]?.ready).toEqual(['C','A']);
    expect(rows[2]?.changes.map(x=>x.reason)).toEqual(['expire','rotate']);
    expect(rows.every(t=>!t.changes.some(x=>x.reason==='preempt'))).toBe(true);
  });
  it('preempts in the middle of a slice and reduces a boost only after a complete slice',()=>{
    const rows=dispatchTimeline(presets.Wake);
    expect(rows[1]?.threads.C.role).toBe('waiting');
    expect(rows[2]?.changes.map(n=>n.reason)).toEqual(['wake','boost','preempt','run']);
    expect(rows[2]?.running).toEqual(['C']);
    expect(rows[2]?.ready).toEqual(['B','A']);
    expect(rows.slice(2,7).map(row=>row.threads.C.priority)).toEqual([10,10,10,9,9]);
    const normal=dispatchTimeline({...presets.Wake,burst:0});
    expect(normal[2]?.threads.C.role).toBe('ready');
    expect(normal[2]?.running).toEqual(['A']);
    expect(firstDifference(rows,normal)).toBe(2);
    expect(firstDifference(rows,dispatchTimeline(presets.Wake))).toBe(-1);
    const fixed=dispatchTimeline({...presets.Wake,input:16});
    expect(fixed.every(row=>row.threads.C.priority===16)).toBe(true);
    expect(fixed[2]?.threads.C.role).toBe('running');
    expect(fixed[2]?.changes.some(n=>n.reason==='preempt')).toBe(true);
  });
  it('accounts for identical work on one or two CPUs, including idle time and a late wakeup',()=>{
    const one=dispatchTimeline(presets.Wake),two=dispatchTimeline(presets.Parallel);
    expect(totals(one).map(t=>t.finish)).toEqual([13,14,7]);
    expect(totals(two).map(t=>t.finish)).toEqual([7,5,7]);
    expect(firstDifference(one,two)).toBe(0);
    expect(totals(two).map(t=>t.used)).toEqual([5,4,5]);
    const idle=dispatchTimeline({...presets.Parallel,wake:8});
    expect(idle[6]?.running).toEqual([null,null]);
    expect(idle[6]?.changes[0]?.reason).toBe('idle');
    expect(idle.at(-1)?.running.filter(Boolean)).toEqual(['C']);
  });

  it('conserves work and respects readiness and priority under every offered configuration',()=>{
    const errors:string[]=[];
    const data=CatalogSchema.parse(windowsCatalog);
    const priority=data.chapters.find(row=>row.id==='priority-boost');
    const parts=new Set(priority?.steps.concat(priority.extra).flatMap(edge=>[edge.from,edge.to]));
    const sources=new Set(Object.keys(data.sources));
    const levels=[7,8,9] as const;
    let count=0;
    function check(p:Parameters){
      count++;
      const rows=dispatchTimeline(p);
      function requireState(passes:boolean,description:string){
        if(!passes&&errors.length<8)errors.push(JSON.stringify(p)+' '+description);
      }
      const summary=totals(rows);
      requireState(rows.length<=slotCount+maxWake&&summary.every(t=>t.used===baseWork[t.id]),'work lost');
      requireState(summary.every(t=>t.finish===t.used+t.delay+t.waiting),'wrong finish');
      let accounted=0;
      for(const row of rows){
        const assigned=new Set(row.running.filter(name=>name!==null));
        requireState(row.used===accounted,'incorrect accumulated CPU time');
        requireState(assigned.size===row.running.filter(Boolean).length,'double assignment');
        requireState(row.changes.length>0&&row.changes.every(n=>sources.has(n.source)&&parts.has(n.component)),'broken evidence');
        const waiting=row.ready.map(id=>row.threads[id].priority);
        requireState(!waiting.length||assigned.size===p.cpu,'available CPU left unused');
        requireState(waiting.every((level,i)=>!i||(waiting[i-1]??0)>=level),'ready priorities out of order');
        for(const name of names){
          const w=row.threads[name];
          requireState((w.role==='ready')===row.ready.includes(name),'missing queue member');
          requireState((w.role==='running')===assigned.has(name),'running state disagrees with assignment');
          requireState((w.role==='waiting')===(name==='C'&&row.time<p.wake),'incorrect wakeup');
          requireState(w.used+w.remaining===baseWork[name],'thread work changed');
          requireState(w.priority>=w.base&&w.priority<=w.base+(w.base<16&&name==='C'?p.burst:0),'invalid boost');
          if(assigned.has(name))requireState(w.left>0&&w.left<=p.slice&&w.priority>=(waiting[0]??0),'ready thread outranks runner');
        }
        accounted+=assigned.size;
      }
    }
    for(const cpu of [1,2] as const)for(const slice of [2,3,4] as const){
      for(const worker of levels)for(const peer of levels)for(const input of [...levels,16] as const)
        for(const burst of [0,2] as const)for(let wake=0;wake<=maxWake;wake++){
          check({cpu,slice,worker,peer,input,burst,wake});
        }
    }
    expect(errors).toEqual([]);
    expect(count).toBe(3888);
  });
});
