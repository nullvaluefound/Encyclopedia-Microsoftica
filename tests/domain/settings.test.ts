import { describe, expect, it } from 'vitest';
import { dataBytes, enumerateSettings, expandTemplate, firstMatch, measureKey, registryView } from '../../src/domain/settings-model.ts';

describe('Local application settings',()=>{
  it('selects a view only for a redirected key',()=>{
    expect(registryView(0,false).layout).toBe(registryView(1,false).layout);
    expect(registryView(2,false).layout).toBe('Wide');
    expect(registryView(1,true).layout).toBe(registryView(2,true).layout);
  });
  it('measures each level and column separately and preserves entries across a reorder',()=>{
    expect(measureKey(0)).toMatchObject({chars:9,bytes:10});
    expect(measureKey(1)).toMatchObject({chars:4,bytes:10});
    expect(measureKey(2)).toMatchObject({chars:0,bytes:0});
    expect(enumerateSettings(true).map(dataBytes)).toEqual([4,10]);
    expect(enumerateSettings(false).map(dataBytes)).toEqual([10,4]);
  });
  it('expands names regardless of case and leaves unresolved names alone',()=>{
    expect(expandTemplate(0,'Library')).toMatchObject({size:14,output:'Library: Maps'});
    expect(expandTemplate(1,'Books')).toMatchObject({size:13,output:'Books: Atlas'});
    expect(expandTemplate(2,'Books')).toMatchObject({size:16,output:'%UNKNOWN%: Maps'});
  });
  it('selects the first change in scope that passes the filter',()=>{
    expect(firstMatch(0)).toMatchObject({change:2,name:'Mode'});
    expect(firstMatch(1)).toMatchObject({change:1,name:'Font'});
    expect(firstMatch(2)).toMatchObject({change:3,name:'Layout'});
  });
});
