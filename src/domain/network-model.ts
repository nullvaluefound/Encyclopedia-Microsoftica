import type { Drawing } from './illustration.ts';

export const versionWords=[0x0002,0x0102,0x0202] as const;
export function hexByte(value:number){return value.toString(16).toUpperCase().padStart(2,'0');}
export function splitWord(value:number){
  const lo=value%256,hi=Math.floor(value/256);
  return {lo,hi,host:[lo,hi],network:[hi,lo],version:lo+'.'+hi,hex:'0x'+hexByte(hi)+hexByte(lo)};
}

export const addresses=[
  [192,0,2,7],
  [0x20,0x01,0x0d,0xb8,0,0,0,0,0,0,0,0,0,0,0,7],
  [198,51,100,42],
] as const;
// Only the supplied byte arrays are modeled. The IPv6 sample has one
// compressible run of five all-zero groups.
export function addressParts(chosen:0|1|2){
  const bytes=addresses[chosen];
  const v6=bytes.length===16;
  const groups=v6?Array.from({length:8},(_,i)=>{
    const first=bytes[i*2],second=bytes[i*2+1];
    if(first===undefined||second===undefined)throw Error('Incomplete IPv6 group');
    return (first*256+second).toString(16);
  }):bytes.map(String);
  const full=groups.join(v6?':':'.');
  const text=v6?full.replace(':0:0:0:0:0:','::'):full;
  return {bytes,v6,groups,full,text};
}
export const streams=[
  {bytes:'OK',open:true,status:'2',next:'Consume bytes 0 and 1. Keep reading.'},
  {bytes:'',open:false,status:'0',next:'The peer finished sending. This stream has ended.'},
  {bytes:'',open:true,status:'SOCKET_ERROR',next:'WSAEWOULDBLOCK · Wait for readiness.'},
] as const;
export const links=[
  {scheme:'https',host:'example.test',port:8443,path:'/guide',query:'?part=2'},
  {scheme:'https',host:'example.test',port:8443,path:'/guide',query:''},
  {scheme:'http',host:'docs.test',port:8080,path:'/index',query:'?page=4'},
] as const;
export function urlFields(chosen:0|1|2,separate:boolean){
  const {scheme,host,port,path,query}=links[chosen];
  return {scheme,host,port,path:separate?path:path+query,extra:separate?query:null};
}
export function networkResult({scene,chosen}:Drawing<'networking'>){
  switch(scene){
    case 'startup':return 'wVersion '+splitWord(versionWords[chosen]).version+' · wHighVersion 2.2';
    case 'format':return addressParts(chosen).text;
    case 'receive':{
      const stream=streams[chosen];
      return stream.bytes?stream.bytes+' · '+stream.bytes.length+' of 4 slots':stream.open?'WSAEWOULDBLOCK':'Graceful end of stream';
    }
    case 'url':{
      const fields=urlFields(chosen,true);
      return [fields.host,fields.port,fields.path,fields.extra||'no query'].join(' · ');
    }
  }
}
