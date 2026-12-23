import type {Drawing} from './illustration.ts';

export const programs=[
  {name:'Viewer',pid:4200,session:2},
  {name:'Helper',pid:5020,session:2},
  {name:'Remote',pid:8500,session:7},
] as const;
export const attached=[2,null,7] as const;
export const moments=['Before','Handoff','After'] as const;
export const stations=[
  {label:'S2',name:'WinSta0',session:2,interactive:true},
  {label:'S7',name:'WinSta0',session:7,interactive:true},
  {label:'B2',name:'Reports',session:2,interactive:false},
] as const;
export const desktops=[
  {label:'D',name:'Default',active:true},
  {label:'S',name:'Studio',active:false},
] as const;
export const threads=[
  {name:'UI',tid:6100,desktop:desktops[0]},
  {name:'Renderer',tid:6104,desktop:desktops[0]},
  {name:'Layout',tid:6112,desktop:desktops[1]},
] as const;
export const capacities=[16,14,24] as const;
export const deskName=desktops[0].name;
export const units=deskName.length+1;
export const required=2*units;
export function property(capacity:number){
  const fits=capacity>=required;
  return {fits,copied:fits?required:0,spare:capacity-required};
}

export function userdeskResult({scene,chosen}:Drawing<'userdesk'>):string{
  switch(scene){
    case 'group':{
      const {pid,session}=programs[chosen];
      return 'PID '+pid+' · session '+session;
    }
    case 'console':{
      const id=attached[chosen];
      return id===null?'0xFFFFFFFF · none attached':'Session '+id+' · '+(id===programs[0].session?'same as':'different from')+' caller';
    }
    case 'station':{
      const {label,name,session}=stations[chosen];
      return label+' · '+name+' in session '+session;
    }
    case 'thread':{
      const {tid,desktop}=threads[chosen];
      return 'TID '+tid+' · '+desktop.label+' · '+desktop.name;
    }
    case 'name':{
      const {spare,fits}=property(capacities[chosen]);
      return (fits?deskName:'No copy')+' · '+required+' needed · '+Math.abs(spare)+(fits?' spare':' short');
    }
  }
}
