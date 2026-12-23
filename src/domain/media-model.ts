import type { Drawing } from './illustration.ts';

export const channels=[2,1,6] as const;
export const packetSets=[[120,48],[],[48,120]] as const;
export type Lookup='Stopped'|'Running'|'Released';
export const activity:readonly (readonly [Lookup,Lookup])[]=[
  ['Running','Stopped'],['Stopped','Stopped'],['Released','Released'],
];
export const strideValues=[12,9,16] as const;
export const sampleTimes=[400000,0,null] as const;

type Media=Drawing<'media'>;
export type Index=Media['chosen'];
export function mixSize(chosen:Index,frames:number){
  const count=channels[chosen];
  const bytes=count*4;
  return {count,bytes,total:frames*bytes,ms:frames/48};
}

export function packetSize(queue:readonly number[]){
  const [next=0,...later]=queue;
  const behind=later.reduce((a,b)=>a+b,0);
  return {next,behind,total:next+behind,output:next+' frames · '+(next?behind+' behind':'queue empty')};
}

export function audioStatus(streams:readonly Lookup[]){
  const available=streams.filter(v=>v!=='Released').length;
  const running=streams.filter(v=>v==='Running').length;
  const state=running?'Active':available?'Inactive':'Expired';
  const output=state+' · '+(available?running+' of '+available+' running':'no streams');
  return {state,available,running,output};
}

export function bitmapPixel(stride:number,offset:number) {
  if(!Number.isInteger(stride)||stride<9||!Number.isInteger(offset)||offset<0||offset>=48)return;
  const row=Math.floor(offset/stride);
  const inRow=offset%stride;
  if(row>=3||row===2&&inRow>=9)return {kind:'unused' as const};
  if(inRow>=9)return {kind:'gap' as const,row};
  const column=Math.floor(inRow/3);
  return {
    kind:'color' as const,row,column,index:row*3+column,
    channel:inRow%3,first:row*stride+column*3,
  };
}

export function mediaInterval(chosen:Index,ms:number) {
  const ticks=sampleTimes[chosen];
  if(ticks===null)return {ticks,start:null,end:null,phase:'Unknown',output:'No sample time'};
  const start=ticks/10000;
  const end=start+40;
  return {ticks,start,end,phase:ms<start?'Before':ms<end?'Inside':'After',output:ticks+' ticks · '+start+' ms'};
}

export function mediaResult({chosen,scene}:Media) {
  switch(scene){
    case 'mix':{
      const {bytes,total}=mixSize(chosen,120);
      return bytes+' B per frame · '+total+' B';
    }
    case 'packets':return packetSize(packetSets[chosen]).output;
    case 'sessions':return audioStatus(activity[chosen]??[]).output;
    case 'bitmap':{
      const stride=strideValues[chosen];
      return 'Rows at 0, '+stride+', '+2*stride+' B';
    }
    case 'clip':return mediaInterval(chosen,0).output;
  }
}
