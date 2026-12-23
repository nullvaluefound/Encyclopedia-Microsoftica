import type { Box } from './layout.ts';

// Place a reading card beside its trigger without covering the selected node.
// Prefer the open vertical side, then use one side on short screens.
export function previewBox(bounds:Box,node:Box,measured:number) {
  const padding=Math.max(0,Math.min(6,(bounds.width-1)/2,(bounds.height-1)/2));
  const width=Math.max(0,Math.min(278,bounds.width-padding*2));
  const right=bounds.x+bounds.width-padding;
  const bottom=bounds.y+bounds.height-padding;
  const top=bounds.y+padding;
  const left=bounds.x+padding;
  const east=node.x+node.width+padding;
  const west=node.x-padding;
  const north=node.y-padding;
  const south=node.y+node.height+padding;
  const upper=north-top;
  const lower=bottom-south;
  const clamp=(n:number,min:number,max:number)=>Math.max(min,Math.min(n,max));
  const height=Math.max(0,Math.min(measured,bottom-top));
  if(Math.max(upper,lower)>=height){
    const below=lower>=height;
    const y=clamp(below?south:north-height,top,bottom-height);
    const x=clamp(node.x+node.width*.5-58,left,right-width);
    return {x,y,width,height,side:below?'below':'above'} as const;
  }
  const roomEast=right-east;
  const roomWest=west-left;
  if(Math.max(roomEast,roomWest)>=width) {
    const y=clamp(node.y+node.height*.5-height*.42,top,bottom-height);
    const after=roomEast>=width;
    const x=clamp(after?east:west-width,left,right-width);
    return {x,y,width,height,side:after?'right':'left'} as const;
  }
  // Narrow, fully onscreen diagrams may leave only part of the long text
  // visible at once. Keep the title and actions scrollable with the content.
  const h=Math.min(height,Math.max(48,upper,lower));
  const x=clamp(node.x+(node.width-width)/2,left,right-width);
  const y=clamp(lower>=upper?south:north-h,top,bottom-h);
  return {x,y,width,height:h,side:lower>=upper?'below':'above'} as const;
}
