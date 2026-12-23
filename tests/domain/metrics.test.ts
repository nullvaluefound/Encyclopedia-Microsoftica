import {describe,expect,it} from 'vitest';
import {depths,metricsResult,rateBetween,readings,summary} from '../../src/domain/metrics-model.ts';

describe('performance monitor examples',()=>{
  it('represents an absent observation differently from a measured zero',()=>{
    expect(readings[0].value).toBe(0);
    expect(readings[2].value).toBeNull();
    expect(metricsResult({kind:'metrics',scene:'validity',chosen:0})).toContain('plot 0');
    expect(metricsResult({kind:'metrics',scene:'validity',chosen:2})).toContain('leave gap');
  });
  it('uses the time interval in the denominator and excludes unordered pairs',()=>{
    expect(rateBetween(0,3)).toMatchObject({seconds:6,jobs:120,rate:20});
    expect(rateBetween(1,3)).toMatchObject({seconds:4,jobs:100,rate:25});
    expect(rateBetween(2,3)).toMatchObject({seconds:1,jobs:20,rate:20});
    expect(rateBetween(1,2)?.rate).toBeCloseTo(80/3);
    for(const [a,b] of [[0,0],[2,1],[3,4],[-1,3]] as const)expect(rateBetween(a,b)).toBeUndefined();
  });
  it('distinguishes a short spike and a constant series with identical sums',()=>{
    expect(summary(depths[0])).toEqual({sum:20,min:5,max:5,mean:5});
    expect(summary(depths[1])).toEqual({sum:20,min:2,max:14,mean:5});
    expect(summary(depths[2])).toEqual({sum:24,min:3,max:9,mean:6});
  });
});
