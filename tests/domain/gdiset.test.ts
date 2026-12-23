import {describe, expect, it} from 'vitest';
import {belongs, coverage, grid, inShape, member, moves, shapeA, shapeB} from '../../src/domain/gdiset-model.ts';

describe('GDI selection preview',()=>{
  it('represents each square once and uses all four combinations of membership',()=>{
    expect(new Set(grid.map(p=>p.x+','+p.y)).size).toBe(24);
    expect(grid.filter(({x,y})=>inShape(shapeA,x,y))).toHaveLength(12);
    expect(grid.filter(({x,y})=>inShape(shapeB,x,y))).toHaveLength(12);
    expect(new Set(grid.map(({x,y})=>member(x,y).description))).toEqual(new Set(['in A only','in B only','in both','in neither']));
    for(const {x,y} of grid){
      const a=x<8&&y<6;
      const b=x>4&&y>2;
      expect(belongs(0,x,y)).toBe(a||b);
      expect(belongs(1,x,y)).toBe(a&&b);
      expect(belongs(2,x,y)).toBe(Number(a)+Number(b)===1);
    }
  });
  it('keeps equal bounds for a union and an exclusive union with different areas',()=>{
    const full={x:0,y:0,width:12,height:8};
    expect(coverage(0)).toEqual({bounds:full,area:80,empty:16});
    expect(coverage(2)).toEqual({bounds:full,area:64,empty:32});
    expect(coverage(1)).toEqual({bounds:{x:4,y:2,width:4,height:4},area:16,empty:0});
  });
  it('keeps the translated marker inside and preserves the size of the overlap',()=>{
    const {bounds}=coverage(1);
    for(const [dx,dy] of moves){
      const moved={...bounds,x:bounds.x+dx,y:bounds.y+dy};
      expect(inShape(moved,5+dx,3+dy)).toBe(true);
      expect(grid.filter(({x,y})=>inShape(moved,x,y))).toHaveLength(4);
    }
  });
});
