import type { Drawing } from './illustration.ts';

export const lines=['atlas.exe deep blue','atlas.exe "deep blue"','atlas.exe'] as const;
export const argumentsByLine=[['atlas.exe','deep','blue'],['atlas.exe','deep blue'],['atlas.exe']] as const;
export const roles=['STDIN','STDOUT','STDERR'] as const;
export const associations=['console input buffer','local pipe','screen buffer'] as const;
export const queue=['Key ↓','Key ↑','Resize','Mouse'] as const;
export const characters='ABCDEFGHIJKLMNOPQRSTUVWX';

export function cellRun(n:number){
  const copied=characters.slice(6,6+n);
  return {copied,short:n>copied.length,lastIndex:5+copied.length};
}
export function batch(capacity:number,peek:boolean){
  const returned=queue.slice(0,capacity);
  return {returned,remaining:queue.slice(peek?0:returned.length)};
}
export function termResult({scene,chosen}:Drawing<'term'>){
  switch(scene){
    case 'arguments':{
      const args=argumentsByLine[chosen];
      return args.length+' argument'+(args.length>1?'s':'')+' · '+args.join(' / ');
    }
    case 'streams':return roles[chosen]+' · '+associations[chosen];
    case 'read':
    case 'peek':{
      const {returned,remaining}=batch([1,2,6][chosen]??0,scene==='peek');
      return returned.length+(scene==='peek'?' copied':' read')+' · '+remaining.length+' queued';
    }
  }
}
