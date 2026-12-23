import { describe, expect, it } from 'vitest';
import { screens, gap, toScreen, bounds, placements, cover, contains, locate, panel, bottomEdge, rightEdge, overlap } from '../../src/domain/display-model.ts';

describe('multi-display model',()=>{
  it('uses inclusive top-left and exclusive bottom-right edges',()=>{
    expect(locate({x:0,y:180},0).direct?.id).toBe('A');
    expect(locate({x:-1,y:180},0).direct?.id).toBe('B');
    expect(locate({x:320,y:0},0).direct?.id).toBe('A');
    expect(locate({x:320,y:-1},0).direct?.id).toBe('C');
    expect(locate({x:0,y:900},0).matches).toHaveLength(0);
    expect(locate(toScreen({x:239,y:0}),0).direct?.id).toBe('B');
    expect(locate(toScreen({x:240,y:0}),0).direct?.id).toBe('A');
  });
  it('exposes gaps, primary and nearest choices and ambiguous distances',()=>{
    expect(contains(bounds,gap)).toBe(true);
    expect(locate(gap,0).matches).toHaveLength(0);
    expect(locate(gap,1).matches).toEqual([screens[0]]);
    expect(locate(gap,2).matches).toEqual([screens[1]]);
    expect(locate({x:-90,y:90},2).matches).toEqual([screens[0],screens[1]]);
    for(const screen of screens){
      for(const option of [0,1,2] as const)expect(locate(screen,option).matches).toEqual([screen]);
    }
  });
  it('partitions the candidate by actual overlap, including gaps and ties',()=>{
    expect(cover(placements[0]).areas).toEqual([60000,20000,0]);
    expect(cover(placements[1]).areas).toEqual([24000,0,56000]);
    expect(cover(placements[2]).winners).toEqual([]);
    expect(cover({...placements[0],x:-200}).winners).toEqual([screens[0],screens[1]]);
    for(let x=-1280;x<=1200;x+=40)for(let y=-540;y<=700;y+=40){
      const box={x,y,width:400,height:200};
      const {max,winners,areas}=cover(box);
      expect(areas.reduce((sum,v)=>sum+v,0)).toBeLessThanOrEqual(80000);
      expect(winners.every(s=>overlap(s,box)===max&&max>0)).toBe(true);
    }
  });
  it('anchors the complete panel in the work area and keeps positions signed',()=>{
    for(const {work} of screens){
      const placement=panel(work);
      expect(overlap(work,placement)).toBe(240*120);
      expect(rightEdge(placement)).toBe(rightEdge(work));
      expect(bottomEdge(placement)).toBe(bottomEdge(work));
    }
    expect(panel(screens[1].work).x).toBe(-240);
    expect(panel(screens[2].work).y).toBe(-120);
  });
});
