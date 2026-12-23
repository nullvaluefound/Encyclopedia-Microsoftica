import {describe,expect,it} from 'vitest';
import {apps,bindings,folders,queueState,webhostResult} from '../../src/domain/webhost-model.ts';

describe('IIS configuration examples',()=>{
  it('keeps host, protocol, virtual path, folder and pool distinct',()=>{
    expect(bindings[0].host).toBe(bindings[1].host);
    expect(bindings[0].protocol).not.toBe(bindings[1].protocol);
    expect(bindings[1].protocol).toBe(bindings[2].protocol);
    expect(bindings[1].host).not.toBe(bindings[2].host);
    expect(webhostResult({kind:'webhost',scene:'apps',chosen:0})).toBe('/ · /index.html');
    expect(webhostResult({kind:'webhost',scene:'folders',chosen:1})).toBe('/covers · /books/covers');
    expect(folders[1].target).toBe('Artwork');
    expect(apps.filter(app=>app.pool==='LibraryPool').map(a=>a.path)).toEqual(['/','/books']);
  });
  it('accounts for every arrival without changing the limit',()=>{
    for(const choice of [0,1,2] as const){
      for(let n=0;n<=8;n++){
        const {held,waiting,limit,free,excess}=queueState(choice,n);
        expect(held+free).toBe([12,10,8][choice]);
        expect(held+excess).toBe(waiting+n);
        expect(held).toBeLessThanOrEqual(limit);
        expect(excess*free).toBe(0);
      }
    }
    expect(queueState(1,2)).toMatchObject({held:10,free:0,excess:1});
    expect(queueState(2,1).excess).toBe(1);
  });
});
