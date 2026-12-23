import {it,expect} from 'vitest';
import {batch,queue,cellRun,termResult} from '../../src/domain/term-model.ts';

it('keeps the full queue on peek and exactly the unread tail after a consuming read',()=>{
  for(let count=1;count<=6;count++){
    const preview=batch(count,true);
    const read=batch(count,false);
    expect(preview.returned).toEqual(read.returned);
    expect(preview.remaining).toEqual(queue);
    expect([...read.returned,...read.remaining]).toEqual(queue);
    expect(read.returned).toHaveLength(Math.min(count,4));
  }
  expect(termResult({kind:'term',scene:'arguments',chosen:1})).toBe('2 arguments · atlas.exe / deep blue');
});

it('reports which output cells are valid at the row and buffer boundaries',()=>{
  expect(cellRun(2)).toEqual({copied:'GH',lastIndex:7,short:false});
  expect(cellRun(3)).toEqual({copied:'GHI',lastIndex:8,short:false});
  expect(cellRun(18).short).toBe(false);
  expect(cellRun(19).short).toBe(true);
  expect(cellRun(24).lastIndex).toBe(23);
});
