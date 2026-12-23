import type {Drawing} from './illustration.ts';

export const readSizes=[2,5,8] as const;
export const messages=['HELLO','OK'] as const;
export const mailbox=[[],[4],[2,7]] as const;
const packets=[{tag:7,size:6},{tag:7,size:4},{tag:8,size:6}] as const;
export const contracts=[['Palette',1,0],['Palette',1,2],['Layout',1,0]] as const;
export const endpoints=['AtlasPalette','AtlasLayout'] as const;

type Picture=Drawing<'communication'>;
type PipeRead={start:number;text:string;partial:boolean;waiting:string[]};
export function pipeReads(size:number,stream=false){
  const reads:PipeRead[]=[];
  const pending:string[]=stream?[messages.join('')]:[...messages];
  if(!Number.isInteger(size)||size<1||size>8)return reads;
  let start=0;
  while(pending.length){
    const first=pending.shift()??'';
    const text=first.slice(0,size);
    const rest=first.slice(size);
    if(rest)pending.unshift(rest);
    reads.push({start,text,partial:!!rest&&!stream,waiting:[...pending]});
    start+=text.length;
  }
  return reads;
}

export function mailStats(notes:readonly number[]){
  const [size]=notes;
  const count=notes.length;
  return {size,count,output:(size===undefined?'MAILSLOT_NO_MESSAGE':size+' bytes next')+' · count '+count};
}

export function copyDecision(chosen:Picture['chosen']){
  const {size,tag}=packets[chosen];
  const accepted=tag===7&&size===6;
  return {tag,size,accepted,output:accepted?size+' bytes copied':(tag===7?'Wrong size':'Unknown tag')+' · no copy'};
}

export function messageResult({scene,chosen}:Picture){
  switch(scene){
    case 'pipe':{
      const size=readSizes[chosen];
      const first=pipeReads(size)[0];
      if(!first)return;
      const spare=size-first.text.length;
      return first.text+' · '+first.text.length+' bytes · '+(first.partial?
        first.waiting[0]?.length+' left in '+messages[0]:spare?spare+' unused':messages[1]+' remains');
    }
    case 'mail':return mailStats(mailbox[chosen]).output;
    case 'copy':return copyDecision(chosen).output;
    case 'identity':{
      const [name,major,minor]=contracts[chosen];
      return name+' · major '+major+' · minor '+minor;
    }
    case 'address':return chosen===2?undefined:'ncalrpc:['+endpoints[chosen]+']';
  }
}
