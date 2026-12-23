import type {Drawing} from './illustration.ts';

export const cpuKinds=['x86','x64','ARM64'] as const;
export const codes=[0,9,12] as const;
export const wowCapacity=[32,8,32] as const;
export const guestAnswers=[true,false,null];
export const shared='C:\\Windows';
export const perUser='D:\\Profiles\\A\\Windows';
export const systemPath=shared+'\\System32';
export const guestPath=shared+'\\SysWOW64';
export const setup=['Single-user Windows','Session host · aware','Session host · legacy'];

export function bitviewResult({scene,chosen}:Drawing<'bitview'>):string{
  switch(scene){
    case 'system':return '9 '+(9===codes[chosen]?'=':'≠')+' '+codes[chosen]+' · '+cpuKinds[chosen];
    case 'guest':return guestAnswers[chosen]===null?'Failure · unknown':guestAnswers[chosen]?'S_OK · TRUE':'S_OK · FALSE';
    case 'wow':return chosen===2?'0 · ERROR_CALL_NOT_IMPLEMENTED':wowCapacity[chosen]<=guestPath.length?
      'Need '+(guestPath.length+1)+' · retry':guestPath.length+' · SysWOW64';
    case 'session':return chosen===2?perUser.length+' · private on session host':
      shared.length+' · shared on '+(chosen===1?'session host':'single-user Windows');
  }
}
