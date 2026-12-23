import type {Drawing} from './illustration.ts';

export type Box={x:number;y:number;width:number;height:number};
export type Position={x:number;y:number};
export const shapeA={x:0,y:0,width:8,height:6};
export const shapeB={x:4,y:2,width:8,height:6};
export const widths=[8,4,12] as const;
export const modes=['OR','AND','XOR'] as const;
export const probes=[5,3,9] as const;
export const moves=[[2,0],[-4,0],[0,2]] as const;
export function inShape({x,y,width,height}:Box,px:number,py:number){
  return px>x&&px<x+width&&py>y&&py<y+height;
}
export function member(x:number,y:number){
  const a=inShape(shapeA,x,y);
  const b=inShape(shapeB,x,y);
  return {a,b,description:a&&b?'in both':a?'in A only':b?'in B only':'in neither'};
}
export function belongs(mode:number,x:number,y:number){
  const {a,b}=member(x,y);
  return mode===0?a||b:mode===1?a&&b:a!==b;
}
export const grid=Array.from({length:24},(_,index)=>({x:index%6*2+1,y:Math.floor(index/6)*2+1}));
export function coverage(mode:number){
  const squares=grid.filter(p=>belongs(mode,p.x,p.y));
  const xs=squares.map(p=>p.x);
  const ys=squares.map(p=>p.y);
  const x=Math.min(...xs)-1;
  const y=Math.min(...ys)-1;
  const width=Math.max(...xs)-x+1;
  const height=Math.max(...ys)-y+1;
  const area=squares.length*4;
  return {area,bounds:{x,y,width,height},empty:width*height-area};
}
export function pointResult(mode:number,x:number,y:number){
  return (belongs(mode,x,y)?'TRUE':'FALSE')+' · ('+x+', '+y+') '+member(x,y).description;
}
export function moved(x:number,y:number){
  return 'Origin ('+x+', '+y+') · marker ('+(x+1)+', '+(y+1)+')';
}
export function gdisetResult({scene,chosen}:Drawing<'gdiset'>){
  switch(scene){
    case 'rectangle':
      return widths[chosen]+' × 6 · '+widths[chosen]*6+' square units';
    case 'combine':
      return ['Union','Overlap','Exactly one'][chosen]+' · '+coverage(chosen).area+' square units';
    case 'point':
      return pointResult(2,probes[chosen],3);
    case 'box':{
      const {bounds,empty}=coverage(chosen);
      return bounds.width+' × '+bounds.height+' · '+empty+' units² outside';
    }
    case 'offset':{
      const [dx,dy]=moves[chosen];
      return moved(4+dx,2+dy);
    }
  }
}
