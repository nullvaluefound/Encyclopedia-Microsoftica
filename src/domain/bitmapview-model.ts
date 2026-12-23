import type { Drawing } from './illustration.ts';

export type Pixel={x:number;y:number};
export type Extent={width:number;height:number};
export type Region=Pixel & Extent;
export type Angle=0|90|180|270|'mirror';
export const original:Extent={width:8,height:6};
export const frames=[1,0,2] as const;
export const zoomBy=[2,1,3] as const;
export const angles=[90,180,'mirror'] as const;
export const sun=[{x:1,y:2},{x:4,y:1},{x:6,y:2}] as const;
export const crops=[{x:2,y:0},{x:0,y:0},{x:4,y:1}] as const;
export const stages=[
  {width:8,height:6,origin:{x:0,y:0},factor:1},
  {width:4,height:3,origin:crops[0],factor:1},
  {width:16,height:12,origin:{x:0,y:0},factor:2},
] as const;
export const pictureSize=({width,height}:Extent)=>width+' × '+height;
export const position=({x,y}:Pixel)=>'('+x+', '+y+')';
export const containsPixel=(p:Pixel,size:Extent)=>p.x>=0&&p.y>=0&&p.x<size.width&&p.y<size.height;
export const factorSize=({width,height}:Extent,n:number)=>({width:width*n,height:height*n});
export const fromCrop=(p:Pixel,origin:Pixel)=>({x:p.x-origin.x,y:p.y-origin.y});
export const toSource=(p:Pixel,factor:number,origin:Pixel={x:0,y:0})=>({
  x:Math.floor(p.x/factor)+origin.x,y:Math.floor(p.y/factor)+origin.y,
});
export const orientedSize=(size:Extent,angle:Angle)=>angle===90||angle===270?
  {width:size.height,height:size.width}:size;
export function turnPixel({x,y}:Pixel,{width,height}:Extent,angle:Angle):Pixel{
  switch(angle){
    case 0:return {x,y};
    case 90:return {x:height-1-y,y:x};
    case 180:return {x:width-1-x,y:height-1-y};
    case 270:return {x:y,y:width-1-x};
    case 'mirror':return {x:width-1-x,y};
  }
}
export function undoTurn(p:Pixel,size:Extent,angle:Angle){
  return turnPixel(p,orientedSize(size,angle),angle===90?270:angle===270?90:angle);
}
const pixels=['........','........','........','..a..b..','.aaaabb.','BBBBBBBB'] as const;
export function swatch(p:Pixel,frame:0|1|2){
  const mark=sun[frame];
  if(mark.x===p.x&&mark.y===p.y)return 'sun';
  switch(pixels[p.y]?.[p.x]){
    case 'B':return 'water';
    case 'a':return 'ridge';
    case 'b':return 'hill';
    default:return 'sky';
  }
}
export function bitmapviewResult({scene,chosen}:Drawing<'bitmapview'>){
  switch(scene){
    case 'frames':return 'Frame '+frames[chosen]+' · sun '+position(sun[frames[chosen]]);
    case 'size':{
      const size=stages[chosen];
      return pictureSize(size)+' · '+size.width*size.height+' pixels';
    }
    case 'crop':{
      const result=fromCrop(sun[1],crops[chosen]);
      return '4 × 3 · sun '+(containsPixel(result,stages[1])?position(result):'outside');
    }
    case 'scale':{
      const n=zoomBy[chosen];
      return pictureSize(factorSize(original,n))+' · '+n*n+' sun pixel'+(n===1?'':'s');
    }
    case 'turn':{
      const angle=angles[chosen];
      return pictureSize(orientedSize(original,angle))+' · sun '+position(turnPixel(sun[1],original,angle));
    }
  }
}
