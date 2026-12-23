import { describe, expect, it } from 'vitest';
import { available, occurrence, outputLength, readBody, title } from '../../src/domain/httpbody-model.ts';

describe('Synchronous WinHTTP diagrams',()=>{
  it('uses distinct header capacities, lengths and occurrence positions',()=>{
    expect(outputLength(20)).toBe('Need 22 B · short 2 B');
    expect(outputLength(22)).toBe('text/plain · length 20 B · spare 0 B');
    expect(outputLength(24)).toBe('text/plain · length 20 B · spare 2 B');
    expect([0,1,2].map(occurrence)).toEqual(['draft · next index 1','final · next index 2','No occurrence at index 2']);
  });
  it('tracks both delivery batches without consuming the queried bytes',()=>{
    for(let split=1;split<title.length;split++){
      expect(available(0,split)).toEqual({consumed:0,ready:split,unread:8});
      expect(available(1,split)).toEqual({consumed:split,ready:8-split,unread:8-split});
      expect(available(2,split)).toEqual({consumed:8,ready:0,unread:0});
    }
  });
  it.each([1,2,3,4,5,6,7,8])('consumes each byte once with a %i-byte buffer before confirming the end',size=>{
    let cursor=0;
    let text='';
    for(let i=0;i<Math.ceil(title.length/size);i++){
      const read=readBody(cursor,size);
      expect(read.done).toBe(false);
      expect(read.next).toBe(cursor+read.chunk.length);
      expect(read.chunk.length).toBeLessThanOrEqual(size);
      cursor=read.next;
      text+=read.chunk;
    }
    expect(text).toBe(title);
    expect(readBody(cursor,size)).toMatchObject({chunk:'',done:true,next:title.length});
  });
});
