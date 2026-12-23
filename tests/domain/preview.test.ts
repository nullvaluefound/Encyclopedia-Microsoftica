import { describe, expect, it } from 'vitest';
import { previewBox } from '../../src/domain/preview.ts';

describe('node preview placement',()=>{
  it('keeps the entire scroll box inside the available viewport, including clipped triggers',()=>{
    for(const width of [0,40,180,320,430,575,1200,1920]){
      for(const height of [0,40,88,132,240,360,768,1080]){
        const frame={x:14,y:68,width,height};
        for(const column of [0,.5,1]){
          for(const row of [0,.5,1]){
            const node={x:14+column*width-64,y:68+row*height-22,width:128,height:44};
            const box=previewBox(frame,node,271);
            expect(box.x).toBeGreaterThanOrEqual(14);
            expect(box.y).toBeGreaterThanOrEqual(68);
            expect(box.width).toBeGreaterThanOrEqual(0);
            expect(box.height).toBeGreaterThanOrEqual(0);
            expect(box.x+box.width).toBeLessThanOrEqual(14+width);
            expect(box.y+box.height).toBeLessThanOrEqual(68+height);
            if(width>720||height>160){
              expect(box.x>=node.x+128||box.y>=node.y+44||box.x+box.width<=node.x||box.y+box.height<=node.y).toBe(true);
            }
          }
        }
      }
    }
  });
});
