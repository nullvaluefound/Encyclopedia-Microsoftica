import { expect,it } from 'vitest';
import { mipChain, textures, ports, position, scissors, passes, cells, mesh, samples } from '../../src/domain/raster-model.ts';

it('counts one slice at a time and selects valid quality indices separately',()=>{
  expect(textures.map(t=>mipChain(t).map(level=>level.texels))).toEqual([[32,8,2,1],[32],[64,16,4,1]]);
  expect(samples.map(row=>row.levels-1)).toEqual([3,1,0]);
});

it('maps positions into each viewport with the positive y axis pointing up',()=>{
  for(const p of ports){
    expect(position(p,-1,1)).toEqual({x:p.x,y:p.y});
    expect(position(p,1,-1)).toEqual({x:p.x+p.w,y:p.y+p.h});
    expect(position(p,0,0)).toEqual({x:p.x+p.w/2,y:p.y+p.h/2});
    for(let k=-20;k<=20;k++){
      const point=position(p,k/20,k/20);
      expect(point.x).toBeCloseTo(p.x+(20+k)*p.w/40);
      expect(point.y).toBeCloseTo(p.y+(20-k)*p.h/40);
    }
  }
});

it('keeps only pixel centers within the selected bounds',()=>{
  for(const box of scissors){
    let actual=0;
    for(const {x,y} of cells){
      const inside=passes(box,x,y);
      expect(inside).toBe(x+0.5>box.left&&x+0.5<box.right&&y+0.5>box.top&&y+0.5<box.bottom);
      if(inside)actual++;
    }
    expect(actual).toBe((box.right-box.left)*(box.bottom-box.top));
  }
  expect(passes(scissors[1],5,2)).toBe(true);
  expect(passes(scissors[1],6,2)).toBe(false);
});

it('treats six consecutive non-indexed vertices as two separate triples',()=>{
  for(const offset of [0,3,6]){
    const selected=mesh.flatMap(item=>item.points.map(()=>item.name)).slice(offset,offset+6);
    expect(selected).toHaveLength(6);
    expect(new Set(selected).size).toBe(2);
    expect(selected[0]).toBe(mesh[offset/3]?.name);
    expect(selected.at(-1)).toBe(mesh[offset/3+1]?.name);
  }
});
