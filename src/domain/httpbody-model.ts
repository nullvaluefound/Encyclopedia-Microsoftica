import type {Drawing} from './illustration.ts';

export const replies=['200 · read body','204 · no content','404 · item missing'] as const;
export const capacities=[22,20,24] as const;
export const stages=['draft','final'] as const;
export const title='NOTEBOOK';
export const value='text/plain';
export const cursors=[0,5,8] as const;
export function outputLength(bytes:number){
  const written=value.length*2;
  const required=written+2;
  return bytes<required?'Need '+required+' B · short '+(required-bytes)+' B':
    value+' · length '+written+' B · spare '+(bytes-required)+' B';
}
export function occurrence(index:number){
  const field=stages[index];
  return field?field+' · next index '+(index+1):'No occurrence at index '+index;
}
export function available(batch:number,split:number){
  const consumed=[0,split,title.length][batch]??0;
  const ready=(batch===0?split:title.length)-consumed;
  return {consumed,ready,unread:title.length-consumed};
}
export function readBody(cursor:number,size:number){
  const chunk=title.slice(cursor,cursor+size);
  const next=cursor+chunk.length;
  return {chunk,next,done:chunk.length===0,
    message:chunk?chunk.length+(chunk.length===1?' byte · ':' bytes · ')+chunk+' · continue':'0 bytes · end of response'};
}
export function httpbodyResult({scene,chosen}:Drawing<'httpbody'>){
  switch(scene){
    case 'receive':return 'TRUE · '+replies[chosen];
    case 'capacity':return outputLength(capacities[chosen]);
    case 'repeat':return occurrence(chosen);
    case 'ready':{
      const {ready,unread}=available(chosen,3);
      return ready+' available · '+unread+' unread';
    }
    case 'reading':return readBody(cursors[chosen],5).message;
  }
}
