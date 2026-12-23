import type {Drawing} from './illustration.ts';

export const masks=[3,1,2] as const;
export const intervals=['First check','Repeat','New key'] as const;
export function queueBits(index:number,interval=0){
  const requested=masks[index]??3;
  const current=3&requested;
  const fresh=(interval===0?2:interval===1?0:1)&requested;
  return {current,fresh,packed:(current<<16)+fresh};
}
export const targets=['Palette','All','Help'] as const;
export const posted=['Preview','Palette'] as const;
export function peekAt(index:number,remove=true){
  const filter=targets[index];
  const match=posted.find(item=>filter==='All'||filter===item);
  return {match,remaining:posted.filter(item=>!remove||item!==match)};
}
export const returns=[1,0,-1] as const;
export const returnPaths=['dispatch','exit with 7','handle error'] as const;
export const recipients=['Preview','Palette','Clock'] as const;
export const receiverFor=(index:number)=>index===2?'TimerProc':'WindowProc';
export const codes=[0,7,42] as const;

export function winmsgResult({scene,chosen}:Drawing<'message'>){
  switch(scene){
    case 'flags':{
      const {current,fresh}=queueBits(chosen);
      return 'Current '+current+' · New '+fresh;
    }
    case 'peek':{
      const {match,remaining}=peekAt(chosen);
      return (match??'No copy')+' · '+remaining.length+' left';
    }
    case 'branch':return (returns[chosen]===-1?'−1':returns[chosen])+' · '+returnPaths[chosen];
    case 'dispatch':return recipients[chosen]+' · '+receiverFor(chosen);
    case 'quit':return 'GetMessage 0 · exit '+codes[chosen];
  }
}
