import type {Drawing} from './illustration.ts';

export const spellings=['ATLAS\\mira','Mira West','mira@atlas.example'] as const;
export const formats=['Domain + user','Display name','Principal name'] as const;
export const counts=[2,1,5] as const;
export const sidBytes=(count:number)=>8+count*4;
export const records=[
  {group:'Editors',mode:'Enabled',allow:true,deny:true},
  {group:'Visitors',mode:'Disabled',allow:false,deny:false},
  {group:'Reviewers',mode:'Deny only',allow:false,deny:true},
] as const;
export const applications=[
  {account:'Standard',label:'Standard user',field:0},
  {account:'Administrator',label:'Admin desktop',field:0},
  {account:'Administrator',label:'Approved app',field:1},
] as const;
export const bits=['Roaming','Preexisting','Temporary'] as const;
export const profiles=[
  {label:'From another PC',flags:[true,true,false],after:'A server-backed profile can synchronize its changes at sign-out.'},
  {label:'Temporary copy',flags:[false,false,true],after:'Windows removes this temporary profile at sign-out. Changes left only there are lost.'},
  {label:'Roaming only',flags:[true,false,false],after:'Roaming is set. This record lacks the additional preexisting flag.'},
] as const;

export function identityResult({scene,chosen}:Drawing<'identity'>){
  switch(scene){
    case 'name':return spellings[chosen]+' · '+spellings[chosen].length+' characters';
    case 'size':return sidBytes(counts[chosen])+' bytes · '+counts[chosen]+(counts[chosen]===1?' subauthority':' subauthorities');
    case 'groups':return records[chosen].mode+' · member '+records[chosen].allow;
    case 'elevation':return applications[chosen].label+' · field '+applications[chosen].field;
    case 'profile':return bits[chosen]+' · '+profiles[0].flags[chosen];
  }
}
