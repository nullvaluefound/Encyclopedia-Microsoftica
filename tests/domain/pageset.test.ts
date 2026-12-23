import { describe, expect, it } from 'vitest';
import { afterCleanup, align, PAGE, pageRange, UNIT } from '../../src/domain/pageset-model.ts';

describe('Ordinary private memory illustration',()=>{
  it('retains addresses on either boundary and aligns each preceding byte down',()=>{
    for(let i=1;i<=32;i++){
      expect(align(i*PAGE,PAGE)).toBe(i*PAGE);
      expect(align(i*PAGE-1,PAGE)).toBe((i-1)*PAGE);
      expect(align(i*PAGE-1,UNIT)).toBe(i<=16?0:UNIT);
    }
  });
  it('counts every intersecting page, excluding the endpoint of a half-open byte range',()=>{
    for(const start of [0,1,PAGE-2,PAGE-1,PAGE,PAGE+1,2*PAGE-1,2*PAGE]){
      for(const length of [1,2,3,PAGE-1,PAGE,PAGE+1,PAGE+2,2*PAGE]){
        const covered=[0,1,2,3].filter(i=>i*PAGE<start+length&&(i+1)*PAGE>start);
        expect(pageRange(start,length)).toEqual({first:covered[0],last:covered.at(-1),end:start+length-1,count:covered.length});
      }
    }
  });
  it('distinguishes partial decommit, whole decommit and release',()=>{
    expect(afterCleanup(0).states).toEqual(['Committed','Reserved','Reserved','Committed']);
    expect(afterCleanup(0,8191,1).remaining).toBe(3);
    expect(afterCleanup(1)).toEqual({states:Array(4).fill('Reserved'),remaining:0,held:4});
    expect(afterCleanup(2)).toEqual({states:Array(4).fill('Free'),remaining:0,held:0});
  });
});
