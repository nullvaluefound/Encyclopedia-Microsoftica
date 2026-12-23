import { expect,it } from 'vitest';
import { batchSizes,batchState,events,eventFields,eventData } from '../../src/domain/journal-model.ts';
it('closes each consumed batch before the next call and preserves a short final batch',()=>{
  for(const size of batchSizes){
    const seen:string[]=[];
    for(let i=0;i<=Math.ceil(events.length/size);i++){
      const {closed,handles,pending,done}=batchState(size,i);
      expect(closed).toEqual(seen);
      expect([...closed,...handles,...pending]).toEqual(events);
      expect(done).toBe(seen.length===events.length);
      expect(handles.length).toBeLessThanOrEqual(size);
      seen.push(...handles);
    }
    expect(seen).toEqual(events);
  }
  expect(batchState(2,1)).toEqual({closed:['A','B'],handles:['C'],pending:[],done:false});
});
it('keeps the property array in requested order',()=>{
  expect(eventFields.map(fields=>fields.map(name=>eventData[name].value))).toEqual([
    ['42'],['Atlas.Paint','42'],['Atlas.Paint/Operational','Atlas.Paint'],
  ]);
});
