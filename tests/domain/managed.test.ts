import { describe, expect, it } from 'vitest';
import { afterCollection, batches, checkpoints, countsAt, intervalBytes, modules } from '../../src/domain/managed-model.ts';

describe('Runtime figures',()=>{
  it('keeps the library names the same while varying versions and contexts',()=>{
    expect(modules[1].name).toBe(modules[2].name);
    expect(modules[1].version.slice(0,2)).toEqual(modules[2].version.slice(0,2));
    expect(modules[1].version.slice(2)).not.toEqual(modules[2].version.slice(2));
    expect(new Set(modules.map(item=>item.context)).size).toBe(3);
  });
  it('leaves skipped generations untouched and reclaims only included objects with no path from a root',()=>{
    for(const start of [0,1,2] as const)for(const scope of [0,1,2] as const){
      const absent=afterCollection(start,scope,false);
      const live=afterCollection(start,scope,true);
      if(scope<start){
        expect(absent).toEqual(live);
        expect(absent.generation).toEqual(start);
      }else{
        expect(absent.generation).toBeNull();
        expect(live.generation).toBe(start<2?start+1:2);
      }
    }
  });
  it('advances multiple counters on the same event',()=>{
    expect([0,1,2,3,4,5].map(countsAt)).toEqual([[0,0,0],[1,0,0],[2,0,0],[3,1,0],[4,1,0],[5,2,1]]);
  });
  it('keeps checkpoint totals consistent regardless of later reachability',()=>{
    for(const i of [0,1,2] as const){
      const {allocated,reachable,unreachable}=intervalBytes(i);
      expect(allocated).toEqual(batches.slice(i).reduce<number>((a,b)=>a+b,0));
      expect(allocated+checkpoints[i]).toBe(checkpoints[3]);
      expect(reachable+unreachable).toBe(allocated);
    }
    expect(intervalBytes(2).reachable).toBe(0);
  });
});
