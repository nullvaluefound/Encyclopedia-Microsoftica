import { describe,expect,it } from 'vitest';
import { marker,opportunities,overlap,schedulerResult } from '../../src/domain/scheduler-model.ts';
import { family,manifestResult,packed } from '../../src/domain/manifest-model.ts';

describe('task trigger and policy probes',()=>{
  it('counts from the anchor and crosses the hour without dropping a boundary',()=>{
    expect(opportunities(14,7)).toEqual([1,8]);
    expect(opportunities(14,2)).toEqual([1,3,5,7,9,11,13]);
    expect([0,15,60,90].map(marker)).toEqual(['09:00','09:15','10:00','10:30']);
  });
  it('distinguishes the four policies on both sides of the first completion',()=>{
    const states=(minute:number)=>[0,1,2,3].map(policy=>{
      const {a,b}=overlap(policy,minute);
      return [a,b];
    });
    expect(states(29)).toEqual(Array(4).fill(['running','due at 30']));
    expect(states(30)).toEqual([['running','running'],['running','waiting'],['running','skipped'],['stopped','running']]);
    expect(states(40)).toEqual([['complete','running'],['complete','running'],['complete','skipped'],['stopped','running']]);
    expect(states(50)).toEqual([['complete','complete'],['complete','running'],['complete','skipped'],['stopped','complete']]);
    expect(overlap(1,60).b).toBe('complete');
    expect(schedulerResult({kind:'scheduler',scene:'instances',chosen:3})).toBe('3 · Stop existing');
    expect(schedulerResult({kind:'scheduler',scene:'period',chosen:3})).toBeUndefined();
  });
});

describe('package and application identifiers',()=>{
  it('keeps all four 16-bit words exact, including numbers above the safe integer limit',()=>{
    expect(packed([0,0,1,0])).toBe(65536n);
    expect(packed([65535,65535,65535,65535])).toBe(0xffffffffffffffffn);
    expect(packed([2,1,256,4])).toBe(0x0002000101000004n);
  });
  it('distinguishes the family from the package and the application within it',()=>{
    expect(family(0)).toBe(family(1));
    expect(family(0)).not.toBe(family(2));
    const app=(chosen:0|1|2)=>manifestResult({kind:'manifest',scene:'app',chosen});
    expect(app(1)).toBe(family(0)+'!Viewer');
    expect(app(2)).toBe(family(2)+'!Editor');
    expect(app(2)).not.toBe(app(0));
  });
});
