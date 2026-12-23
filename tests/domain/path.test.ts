import { describe, expect, it } from 'vitest';
import { buildPath, paths, volumeList, volumeName, volumeWalk } from '../../src/domain/path-model.ts';

describe('Worked directory and mount examples',()=>{
  it('uses an explicit base only when the fragment keeps that part of the path',()=>{
    expect(buildPath('resolve',0,'Desk').path).toBe('C:\\Desk\\Notes\\note.txt');
    expect(buildPath('resolve',1).path).toBe('C:\\Lab\\Art\\map.png');
    expect(buildPath('resolve',2,'Desk').path).toBe('C:\\readme.txt');
    expect(buildPath('join',0).path).toBe('C:\\Lab\\Maps\\Tiles\\a.png');
    expect(buildPath('join',1,'Desk').path).toBe('C:\\Art\\a.png');
    expect(buildPath('join',2,'Desk').path).toBe('D:\\Art\\a.png');
  });
  it('switches only when a path reaches a mounted folder',()=>{
    for(const choice of [0,1,2] as const) {
      const steps=volumeWalk(choice);
      expect(steps.filter(s=>s.crossed)).toHaveLength(choice);
      expect(steps.at(-1)?.volume).toBe(['System','Art','Tiles'][choice]);
    }
    expect(paths[1]).not.toBe(paths[2]);
    expect(volumeName(1).guid).toBe(volumeName(2).guid);
    expect(volumeName(0).guid).not.toBe(volumeName(2).guid);
    expect(volumeName(2).guid).toHaveLength(49);
  });
  it('counts the individual string terminators and final list terminator',()=>{
    for(let space=0;space<=18;space++){
      const list=volumeList(space);
      expect(list.required).toBe(17);
      expect(list.visible).toBe(14);
      expect(list.chars.split('\0')).toEqual(['D:\\','C:\\Lab\\Art\\','','']);
      expect(list.missing).toBe(Math.max(0,17-space));
    }
  });
});
