import { describe, expect, it } from 'vitest';
import { addressParts, splitWord, urlFields } from '../../src/domain/network-model.ts';
import { illustrationIssue } from '../../src/domain/illustration.ts';

describe('Networking illustrations',()=>{
  it('distinguishes byte significance, local order, and version words',()=>{
    expect(splitWord(0x0102)).toMatchObject({lo:2,hi:1,version:'2.1'});
    expect(splitWord(443)).toMatchObject({host:[187,1],network:[1,187],hex:'0x01BB'});
    expect(splitWord(65535)).toMatchObject({host:[255,255],network:[255,255]});
    expect(splitWord(0)).toMatchObject({hex:'0x0000'});
  });
  it('preserves both wide text and full input bytes in the printed address',()=>{
    expect(addressParts(1)).toMatchObject({full:'2001:db8:0:0:0:0:0:7',text:'2001:db8::7'});
    expect(addressParts(1).bytes).toHaveLength(16);
    expect(addressParts(0).text).toBe('192.0.2.7');
    expect(addressParts(2).text).toBe('198.51.100.42');
  });
  it('reports an omitted field separately from an empty field',()=>{
    expect(urlFields(1,true).extra).toBe('');
    expect(urlFields(0,false)).toMatchObject({path:'/guide?part=2',extra:null});
    expect(urlFields(0,true)).toMatchObject({path:'/guide',extra:'?part=2'});
  });
  it('distinguishes no bytes ready from an orderly end after draining the stream',()=>{
    const picture={kind:'networking',scene:'receive',chosen:1} as const;
    expect(illustrationIssue(picture,'WSAEWOULDBLOCK')).toMatch(/network/);
    expect(illustrationIssue({...picture,chosen:2},'WSAEWOULDBLOCK')).toBeFalsy();
  });
});
