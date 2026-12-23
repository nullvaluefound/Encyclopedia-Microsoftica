import type {Drawing} from './illustration.ts';

export const reach=[
  {bits:0x010,label:'IPv4 subnet'},
  {bits:0x440,label:'IPv4 and IPv6 Internet'},
  {bits:0,label:'disconnected'},
] as const;
export const coverage=[
  {mask:0x10,label:'IPv4 subnet'},
  {mask:0x40,label:'IPv4 Internet'},
  {mask:0x400,label:'IPv6 Internet'},
] as const;
export const code=(value:number,length=3)=>'0x'+value.toString(16).toUpperCase().padStart(length,'0');
export const categories=['Public','Private','Domain authenticated'] as const;
export const domains=[
  {type:1,label:'AD network only',ad:true,authenticated:false},
  {type:0,label:'Non-domain',ad:false,authenticated:null},
  {type:2,label:'AD and authenticated',ad:true,authenticated:true},
] as const;
export const costWords=[0x80002,1,0x40004] as const;
export function splitCost(value:number){
  const base=value&0xffff;
  const flag=value>>>16;
  const level=base===1?'Unrestricted':base===2?'Fixed':base===4?'Variable':'Unknown';
  const condition=flag===8?'nearing limit':flag===4?'roaming':'no flags';
  return {base,level,condition};
}
const missing=0xffffffff;
export const plans=[
  {used:1600,limit:2000},{used:2000,limit:2000},{used:missing,limit:2000},
] as const;
export function balance({used,limit}:{used:number;limit:number}){
  return used===missing||limit===missing?null:Math.max(0,limit-used);
}
export function netlistResult({scene,chosen}:Drawing<'netlist'>){
  switch(scene){
    case 'reach':return code(reach[chosen].bits)+' · '+reach[chosen].label;
    case 'category':return chosen+' · '+categories[chosen];
    case 'domain':return domains[chosen].type+' · '+domains[chosen].label;
    case 'cost':{
      const {level,condition}=splitCost(costWords[chosen]);
      return level+' · '+condition;
    }
    case 'plan':{
      const left=balance(plans[chosen]);
      return left===null?'Estimate unavailable':left+' MB estimated';
    }
  }
}
