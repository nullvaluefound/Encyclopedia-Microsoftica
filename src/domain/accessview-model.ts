import type {Drawing} from './illustration.ts';
export const ownerLabels=['Mira','Kai','No owner'] as const;
export const aclCounts=[3,0,1] as const;
export const indexAt=[1,0,2] as const;
export const entries=[
  {name:'Guests',origin:'explicit',type:'deny'},
  {name:'Editors',origin:'explicit',type:'allow'},
  {name:'Readers',origin:'inherited',type:'allow'},
] as const;
export const fileGroups=['READ','WRITE','EXECUTE'] as const;
export const mapped=[
  ['Read data','Read attributes','Read extended attributes','Read control','Synchronize'],
  ['Write data','Append data','Write attributes','Write extended attributes','Read control','Synchronize'],
  ['Execute','Read attributes','Read control','Synchronize'],
] as const;
export function listStorage(count:number,capacity=96){
  const used=count*24+8;
  return {used,free:capacity-used,count};
}
export function accessviewResult({scene,chosen}:Drawing<'accessview'>){
  switch(scene){
    case 'owner':return ownerLabels[chosen]+' · '+['explicit','defaulted','omit flag'][chosen];
    case 'presence':return ['Present · 0 entries','Present · null pointer','Absent · skip pointer'][chosen];
    case 'capacity':{
      const {used,free,count}=listStorage(aclCounts[chosen]);
      return count+(count===1?' entry':' entries')+' · '+used+' used · '+free+' free';
    }
    case 'entry':{
      const item=entries[indexAt[chosen]];
      return item.name+' · '+item.origin+' '+item.type;
    }
    case 'generic':return 'FILE_GENERIC_'+fileGroups[chosen];
  }
}
