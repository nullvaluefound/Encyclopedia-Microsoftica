import type {Drawing} from './illustration.ts';
export const initialWidth=[1600,0,1280] as const;
export const pixelBits=[24,16,32] as const;
export const statusCode=[2,0,1] as const;
export const stateName=['Disconnected','Connected','Connecting'] as const;
export const localWidths=[960,960,1280] as const;
export const sizes=[[1920,1080],[1280,720],[1600,1000]] as const;
export const difference=(n:number)=>n<0?'−'+(-n):n>0?'+'+n:'0';
export const rawBytes=(w:number,h:number,bits:number)=>(w*h*(bits/8)).toString().replace(/\B(?=(\d{3})+(?!\d))/g,',');
export function remoteviewResult({scene,chosen}:Drawing<'remoteview'>){
  switch(scene){
    case 'dimensions':return (initialWidth[chosen]||960)+' × 900 requested';
    case 'depth':return rawBytes(1600,900,pixelBits[chosen])+' raw bytes';
    case 'status':return statusCode[chosen]+' · '+stateName[statusCode[chosen]];
    case 'fit':return chosen===1?'100% · partial view':localWidths[chosen]/16+'% · full image';
    case 'resize':{
      const [w,h]=sizes[chosen];
      return w+' × '+h+' · '+difference(w-1600)+' px';
    }
  }
}
