import { describe, expect, it } from 'vitest';
import { type Extent, type Pixel, containsPixel, factorSize, fromCrop, original, orientedSize, position,
  stages, sun, swatch, toSource, turnPixel, undoTurn } from '../../src/domain/bitmapview-model.ts';

function pixels({width,height}:Extent):Pixel[]{
  return Array.from({length:width*height},(_,i)=>({x:i%width,y:Math.floor(i/width)}));
}
describe('WIC illustration',()=>{
  it('maps the whole grid one to one for every orientation and restores it in reverse',()=>{
    for(const size of [original,stages[1],stages[2],{width:1,height:6},{width:9,height:1}]){
      for(const angle of [0,90,180,270,'mirror'] as const){
        const output=orientedSize(size,angle);
        const seen=new Set<string>();
        for(const input of pixels(size)){
          const point=turnPixel(input,size,angle);
          expect(containsPixel(point,output)).toBe(true);
          expect(undoTurn(point,size,angle)).toEqual(input);
          seen.add(position(point));
        }
        expect(seen.size).toBe(size.width*size.height);
      }
    }
    expect(turnPixel({x:0,y:0},original,90)).toEqual({x:5,y:0});
    expect(turnPixel({x:7,y:5},original,'mirror')).toEqual({x:0,y:5});
  });
  it('preserves a single marker per frame and counts every nearest-neighbor sample',()=>{
    for(const frame of [0,1,2] as const){
      expect(pixels(original).filter(pixel=>swatch(pixel,frame)==='sun')).toEqual([sun[frame]]);
      for(const factor of [1,2,3]){
        const repeated=pixels(factorSize(original,factor)).map(p=>toSource(p,factor));
        for(const input of pixels(original)){
          expect(repeated.filter(src=>src.x===input.x&&src.y===input.y)).toHaveLength(factor*factor);
        }
        expect(repeated.filter(p=>swatch(p,frame)==='sun')).toHaveLength(factor*factor);
      }
    }
  });
  it('shows exactly the pixels in each of the 20 four-by-three crops',()=>{
    for(const origin of pixels({width:5,height:4})){
      const selected=pixels(original).filter(p=>containsPixel(fromCrop(p,origin),stages[1]));
      expect(selected).toHaveLength(12);
      expect(pixels(stages[1]).map(p=>toSource(p,1,origin))).toEqual(selected);
      expect(selected[0]).toEqual(origin);
    }
  });
});
