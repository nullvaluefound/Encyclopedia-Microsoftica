import { expect,it } from 'vitest';
import { extents, gibibyte, layouts, lengths, partitions, sectorAt, sectors } from '../../src/domain/geometry-model.ts';

it('keeps the common entry length separate from GPT type, ID and MBR allocation',()=>{
  expect(layouts[1].slots).toHaveLength(4);
  expect(layouts[1].slots.filter(Boolean)).toHaveLength(2);
  expect(partitions[1].type).toBe(partitions[2].type);
  expect(partitions[1].id).not.toBe(partitions[2].id);
  expect(lengths[0]*gibibyte).toBe(2**33);
});
it('requires capacity before showing a complete disk list',()=>{
  const short=extents(1);
  expect(short.capacity).toBeLessThan(short.needed);
  expect(short.rows).toEqual([]);
  expect(short.total).toBeUndefined();
  const retry=extents(2);
  expect(retry.needed).toBe(short.needed);
  expect(retry.total).toBe(128);
  expect(retry.rows.map(r=>[r.disk,r.end])).toEqual([[1,64],[2,96]]);
});
it('divides a physical unit into aligned, contiguous logical sectors',()=>{
  for(const at of [0,1,2] as const){
    const {physical,logical}=sectors[at];
    const count=physical/logical;
    for(let i=0;i<count;i++){
      expect(sectorAt(at,i)).toEqual({start:i*logical,last:i*logical+logical-1});
    }
    expect(sectorAt(at,count-1)?.last).toBe(physical-1);
    for(const i of [-1,0.5,count])expect(sectorAt(at,i)).toBeUndefined();
  }
});
