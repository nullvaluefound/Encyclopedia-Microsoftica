import type {Drawing} from './illustration.ts';

export const stack=[
  {role:'Filter DO',driver:'upper filter'},
  {role:'FDO',driver:'function driver'},
  {role:'PDO',driver:'bus driver'},
] as const;
export const requests=[
  {tag:'Read',input:0,output:12},
  {tag:'Write',input:6,output:0},
  {tag:'DeviceControl',input:4,output:16},
] as const;
export const minimum=[8,12,16] as const;
export const capacity=requests[0].output;
export const counts=[12,5,8] as const;

export function driverioResult({scene,chosen}:Drawing<'driverio'>):string{
  switch(scene){
    case 'owner':return stack[chosen].role+' · '+stack[chosen].driver;
    case 'lower':{
      const next=stack[chosen+1];
      return next?next.role+' · one layer lower':'NULL · no lower object';
    }
    case 'fields':{
      const {tag,input,output}=requests[chosen];
      return tag==='DeviceControl'?'Control · '+input+' B in · '+output+' B out':
        tag+' · '+(input||output)+' B requested';
    }
    case 'buffer':return minimum[chosen]<=capacity?'STATUS_SUCCESS · '+capacity+' B capacity · '+(minimum[chosen]===capacity?'exact fit':(capacity-minimum[chosen])+' B spare'):'STATUS_BUFFER_TOO_SMALL · no length';
    case 'complete':return counts[chosen]+' B returned · '+(capacity-counts[chosen])+' B unused';
  }
}
