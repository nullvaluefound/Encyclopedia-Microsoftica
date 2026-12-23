import {expect,it} from 'vitest';
import {amounts, nextBatch, samples, where} from '../../src/domain/instrument-model.ts';

it('consumes the WMI tail on the end status and detects a full final batch on the following call',()=>{
  for(const amount of amounts){
    const ids:string[]=[];
    let pos=0;
    for(let i=0;i<5;i++){
      const {rows,status,next}=nextBatch(amount,pos);
      ids.push(...rows.map(row=>row.tag));
      if(status==='WBEM_S_FALSE'){
        expect(next).toBe(samples.length);
        expect(rows.length).toBe(samples.length%amount);
        break;
      }
      expect(next).toBe(pos+amount);
      pos=next;
    }
    expect(ids).toEqual(['A','B','C']);
  }
});
it('includes exact threshold values and allows an empty set',()=>{
  expect(where(50)).toEqual(samples);
  expect(where(124)).toEqual(where(125));
  expect(where(125).map(s=>s.tag)).toEqual(['B','C']);
  expect(where(126)).toEqual([samples[2]]);
  expect(where(500)).toEqual([]);
});
