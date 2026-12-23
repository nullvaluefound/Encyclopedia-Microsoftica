import {expect,it} from 'vitest';
import {awake,days,leap,februaryOrMarch,marks,formats} from '../../src/domain/calendar-model.ts';
import {accepts,registrations,bits,supported,effective} from '../../src/domain/service-model.ts';

it('agrees with UTC calendar dates and the 1601 epoch, including century exceptions',()=>{
  expect([1900,2000,2023,2024,2100].map(leap)).toEqual([false,true,false,true,false]);
  for(const sample of days){
    const {year,month,day}=sample;
    const stamp=Date.UTC(year,month-1,day);
    const actual=new Date(stamp);
    const expected=actual.getUTCMonth()===month-1?BigInt(stamp-Date.UTC(1601,0,1))*10000n:null;
    expect(februaryOrMarch(sample)).toBe(expected);
  }
  expect(formats.map(item=>item.text.length+1)).toEqual([11,9,13]);
});
it('freezes during sleep and never accumulates more than the observed elapsed time',()=>{
  for(let t=0;t<=60;t++){
    const expected=Array.from({length:t},(_,i)=>i).filter(s=>s<15||s>=35).length;
    expect(awake(t)).toBe(expected);
  }
  expect(marks.map(start=>awake(60)-awake(start))).toEqual([40,25,10]);
});
it('tests individual service flags independently and considers the configured start type before the delay',()=>{
  expect(registrations.map(item=>item.display.length)).toEqual([14,11,11]);
  expect(supported.map(value=>bits.filter(bit=>accepts(value,bit.value)).map(bit=>bit.value))).toEqual([[1],[1,2],[1,8]]);
  expect(effective(3,true)).toEqual(effective(3,false));
  expect(effective(4,true)).toEqual(effective(4,false));
  expect(effective(2,true)).not.toEqual(effective(2,false));
});
