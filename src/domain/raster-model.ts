import type { Drawing } from './illustration.ts';

export const textures=[{w:8,h:4,count:4},{w:8,h:4,count:1},{w:8,h:8,count:4}] as const;
export function mipChain(texture:typeof textures[number]){
  const levels:{w:number;h:number;texels:number}[]=[];
  for(let level=0;level<texture.count;level++){
    const w=Math.max(1,texture.w/2**level),h=Math.max(1,texture.h/2**level);
    levels.push({w,h,texels:w*h});
  }
  return levels;
}
export const samples=[{count:2,levels:4},{count:4,levels:2},{count:8,levels:1}] as const;
export const ports=[
  {x:0,y:0,w:320,h:180},
  {x:0,y:0,w:160,h:180},
  {x:80,y:42,w:160,h:96}
] as const;
export function position(port:typeof ports[number],x:number,y:number){
  return {x:port.x+port.w*(1+x)/2,y:port.y+port.h*(1-y)/2};
}
export const scissors=[
  {left:0,top:0,right:8,bottom:6},
  {left:2,top:1,right:6,bottom:5},
  {left:4,top:0,right:4,bottom:6}
] as const;
export function passes(box:typeof scissors[number],x:number,y:number){
  return x>=box.left&&x<box.right&&y>=box.top&&y<box.bottom;
}
export const cells=Array.from({length:48},(_,i)=>({x:i%8,y:Math.floor(i/8)}));
export const mesh=[
  {name:'A',points:[[0,0],[1,0],[0,1]]},
  {name:'B',points:[[0,1],[1,0],[1,1]]},
  {name:'C',points:[[1,0],[2,0],[1,1]]},
  {name:'D',points:[[1,1],[2,0],[2,1]]}
] as const;

export function rasterResult({scene,chosen}:Drawing<'raster'>){
  switch(scene){
    case 'levels':{
      const chain=mipChain(textures[chosen]);
      const last=chain.at(-1);
      return chain.reduce((sum,level)=>sum+level.texels,0)+' texels · last '+last?.w+' × '+last?.h;
    }
    case 'samples':{
      const {levels}=samples[chosen];
      return levels===1?'1 level · index 0':levels+' levels · indices 0–'+(levels-1);
    }
    case 'port':{
      const p=position(ports[chosen],0.5,0.5);
      return 'x '+p.x+' · y '+p.y;
    }
    case 'clip':{
      const box=scissors[chosen];
      return cells.filter(({x,y})=>passes(box,x,y)).length+' of '+cells.length+' pixels';
    }
    case 'draw':{
      const first=chosen*3;
      return mesh[chosen].name+' + '+mesh[chosen+1]?.name+' · vertices '+first+'–'+(first+5);
    }
  }
}
