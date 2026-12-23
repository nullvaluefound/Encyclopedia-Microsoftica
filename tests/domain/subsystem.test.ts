import { describe,expect,it } from 'vitest';
import { drivePath,roots,slotValue,environment,capacities,distros,subsystemResult } from '../../src/domain/subsystem-model.ts';

describe('Linux distribution fixtures',()=>{
  it('keeps activity distinct from the name and architecture',()=>{
    const cedar=distros.find(d=>d.name==='Cedar');
    expect(cedar?.session).toBe('stopped');
    expect(subsystemResult({kind:'subsystem',scene:'registered',chosen:0})).toBe('Cedar · registered');
    expect(subsystemResult({kind:'subsystem',scene:'version',chosen:1})).toContain('WSL 1');
    expect(subsystemResult({kind:'subsystem',scene:'scope',chosen:0})).toContain('Birch and Fir');
  });
  it('changes only the parent mount on the fixed drive',()=>{
    for(const base of roots){
      if(base)expect(drivePath(base)).toBe(base+'c/Atlas/art.txt');
      else expect(drivePath(base)).toBe('No automatic path');
    }
    expect(drivePath(roots[1],1)).toBe('/windir/c/Atlas');
  });
  it('never exposes text from a short destination and excludes the terminator from the returned length',()=>{
    for(const n of capacities){
      const count=environment.length+1;
      const cells=Array.from({length:12},(_,i)=>slotValue(n,i));
      expect(cells.filter(value=>value.startsWith('Character '))).toHaveLength(n<count?0:count-1);
      expect(cells.filter(value=>value.startsWith('Undefined'))).toHaveLength(n<count?n:0);
      expect(cells.filter(value=>value.startsWith('Outside'))).toHaveLength(12-n);
      expect(cells.filter(value=>value==='Null terminator')).toHaveLength(n<count?0:1);
    }
  });
});
