import { describe, expect, it } from 'vitest';
import { checkboxState, layers, patterns, progressRange, properties } from '../../src/domain/automation-model.ts';

describe('Automation snapshots',()=>{
  it('keeps the sibling ID and enabled state independent of the example language',()=>{
    expect(properties(true)[0]).not.toBe(properties(false)[0]);
    expect(properties(true).slice(1)).toEqual(properties(false).slice(1));
    expect(patterns.map(item=>item[1])).toEqual(['Toggle','SelectionItem','RangeValue']);
  });
  it('keeps indeterminate distinct from off and membership separate from the parent selection',()=>{
    expect(checkboxState(2)).toEqual({roads:true,parks:false,state:2,name:'Indeterminate'});
    expect(checkboxState(0).name).toBe('Off');
    expect(checkboxState(1).name).toBe('On');
    expect(layers[1].selected).toBe(false);
    expect(layers.filter(item=>item.selected)).toHaveLength(2);
  });
  it('preserves the fraction while shifting the coordinate origin',()=>{
    for(const choice of [0,1,2] as const){
      const original=progressRange(choice,false);
      const shifted=progressRange(choice,true);
      expect(original.position-shifted.position).toBe(20);
      expect(original.end-shifted.end).toBe(20);
      expect(original.percent).toBe([0,25,100][choice]);
      expect(shifted.percent).toBe(original.percent);
    }
  });
});
