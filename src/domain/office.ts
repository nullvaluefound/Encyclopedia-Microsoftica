import type {OfficeScenario,OfficeStep,StationId} from './content/catalog-schema.ts';

// The diagram is a teaching layout. Switching networks or reading an
// ordered stop never adds edges to the architectural graph.
export const office={
  lease:{name:'DHCP',role:'Address server',zone:'network',home:'lease'},
  desk:{name:'PC',role:'Windows client',zone:'client',home:'lookup'},
  dns:{name:'DNS',role:'Name server',zone:'network',home:'lookup'},
  web:{name:'IIS',role:'Web server',zone:'web',home:'web'},
  branch:{name:'Branch',role:'Branch WSUS',zone:'updates',home:'updates'},
  studio:{name:'Studio',role:'Studio controller',zone:'directory',home:'inheritance'},
  hub:{name:'Atlas',role:'Hub controller',zone:'directory',home:'replicas'},
  upstream:{name:'Central',role:'Central WSUS',zone:'updates',home:'updates'},
  dfs:{name:'DFS',role:'Namespace server',zone:'files',home:'file'},
  files:{name:'SMB',role:'File server',zone:'files',home:'file'},
  broker:{name:'Broker',role:'RD Connection Broker',zone:'remote',home:'desktop'},
  session:{name:'Session',role:'RD Session Host',zone:'remote',home:'desktop'},
  first:{name:'Node A',role:'Cluster owner',zone:'cluster',home:'cluster'},
  second:{name:'Node B',role:'Cluster peer',zone:'cluster',home:'cluster'},
  host:{name:'Host',role:'Hyper-V host',zone:'virtual',home:'switch'},
  guest:{name:'VM',role:'Guest machine',zone:'virtual',home:'heartbeat'},
} as const satisfies Record<StationId,{name:string;role:string;zone:string;home:string}>;
export const stations=Object.keys(office) as StationId[];

export type OfficePosition={id:string;variant:0|1;index:number};
export const firstStop=(id:string):OfficePosition=>({id,variant:0,index:0});
export function locate(scenario:OfficeScenario,matches:(s:OfficeStep)=>boolean):OfficePosition|undefined{
  for(const variant of [0,1] as const){
    const index=scenario.variants[variant].steps.findIndex(matches);
    if(index>=0)return {id:scenario.id,variant,index};
  }
  return;
}
export function officeState(items:OfficeScenario[],position?:OfficePosition){
  const scenario=items.find(s=>s.id===position?.id)??items[0];
  if(!scenario)throw Error('No infrastructure scenarios');
  const exact=position?.id===scenario.id;
  const variant=exact&&position.variant===1?1:0;
  const path=scenario.variants[variant];
  const index=exact&&Number.isInteger(position.index)&&path.steps[position.index]?position.index:0;
  const step=path.steps[index];
  if(!step)throw Error('Missing infrastructure step');
  return {scenario,path,step,at:{id:scenario.id,index,variant} as OfficePosition};
}

export function selectStation(items:OfficeScenario[],position:OfficePosition,key:StationId):OfficePosition{
  const {scenario,path,at}=officeState(items,position);
  // A second press cycles through the same location on the current path.
  for(let n=1;n<=path.steps.length;n++){
    const index=(at.index+n)%path.steps.length;
    if(path.steps[index]?.host===key)return {...at,index};
  }
  const here=(s:OfficeStep)=>s.host===key;
  const same=locate(scenario,here);
  if(same)return same;
  const home=items.find(item=>item.id===office[key].home);
  const next=home&&locate(home,here);
  if(next)return next;
  for(const item of items){
    const match=locate(item,here);
    if(match)return match;
  }
  return at;
}
