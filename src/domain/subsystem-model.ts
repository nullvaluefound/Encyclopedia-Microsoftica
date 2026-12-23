import type { Drawing } from './illustration.ts';

export const distros=[
  {name:'Birch',version:2,user:1000,bits:7,session:'running'},
  {name:'Cedar',version:1,user:1000,bits:5,session:'stopped'},
  {name:'Fir',version:2,user:1001,bits:1,session:'stopped'}
] as const;
export const lookup=['Cedar','Birch','Ash'] as const;
export const switches=['Process interoperability','Append Windows PATH','Mount Windows drives'] as const;
export const rules=[
  {setting:'processors',file:'.wslconfig',names:['Birch','Fir']},
  {setting:'user.default',file:'wsl.conf',names:['Birch']},
  {setting:'automount.root',file:'wsl.conf',names:['Fir']}
] as const;
export const roots=['/mnt/','/windir/',''] as const;
export const pathParts=['c','Atlas','art.txt'] as const;
export const environment='ART_DIR/p';
export const capacities=[10,9,12] as const;
export function drivePath(root:string,part=2){
  return root?root+pathParts.slice(0,part+1).join('/'):'No automatic path';
}
export function slotValue(capacity:number,index:number){
  if(index>=capacity)return 'Outside advertised buffer';
  if(capacity<=environment.length)return 'Undefined after short buffer';
  if(index===environment.length)return 'Null terminator';
  if(index>environment.length)return 'Spare capacity';
  return 'Character '+environment[index];
}
export function subsystemResult({scene,chosen}:Drawing<'subsystem'>){
  switch(scene){
    case 'registered':{
      const name=lookup[chosen];
      return name+(distros.some(item=>item.name===name)?' · registered':' · no registration');
    }
    case 'version':{
      const {version,user,bits}=distros[chosen];
      return 'WSL '+version+' · UID '+user+' · bits '+bits;
    }
    case 'scope':{
      const {file,names}=rules[chosen];
      return file+' · '+names.join(' and ')+(names.length===1?' only':'');
    }
    case 'mount':return drivePath(roots[chosen]);
    case 'environment':{
      const capacity=capacities[chosen];
      const count=environment.length;
      return capacity<=count?(count+1)+' required · ignore buffer':count+' copied · '+(capacity-count-1)+' spare';
    }
  }
}
