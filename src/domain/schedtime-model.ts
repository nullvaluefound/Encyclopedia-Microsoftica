import type {Drawing} from './illustration.ts';

export const workers=[
  {label:'UI',tid:6100,pid:4200,group:0,mask:5},
  {label:'Renderer',tid:6104,pid:4200,group:1,mask:5},
  {label:'Helper',tid:7160,pid:5020,group:1,mask:10},
] as const;

export const controls=[
  {base:8,disabled:false},
  {base:8,disabled:true},
  {base:16,disabled:false},
] as const;
export const bits=[0,1,2,3];
export const levels=({disabled,base}:typeof controls[number])=>{
  const added=disabled||base>=16?0:2;
  return [base+added,base+Math.max(added-1,0),base];
};
export const setBit=(mask:number,bit:number)=>Boolean(mask&(1<<bit));

export type Slice={start:number;user:number;kernel:number};
export const samples=[
  {start:0,user:650,kernel:100,live:false},
  {start:0,user:60,kernel:40,live:false},
  {start:0,user:350,kernel:150,live:true},
] as const;
export const schedules:readonly [Slice[],Slice[],Slice[]]=[
  [samples[0]],
  [samples[0],{start:200,user:650,kernel:100}],
  [{start:0,user:350,kernel:50},{start:500,user:300,kernel:50}],
];
export function sumWork(rows:readonly Slice[]){
  return rows.reduce((sum,row)=>({
    user:sum.user+row.user,kernel:sum.kernel+row.kernel,
  }),{user:0,kernel:0});
}
export const cpu=({user,kernel}:Pick<Slice,'user'|'kernel'>)=>user+kernel;
export const digits=(value:number)=>value.toLocaleString('en-US');
export function schedtimeResult({scene,chosen}:Drawing<'schedtime'>):string{
  const {tid,pid,group,mask}=workers[chosen];
  const {base,disabled}=controls[chosen];
  const sample=samples[chosen];
  switch(scene){
    case 'owner':return 'TID '+tid+' · PID '+pid;
    case 'boost':return (disabled?'TRUE · disabled':'FALSE · normal')+' · base '+base;
    case 'affinity':return 'Group '+group+' · CPUs '+bits.filter(bit=>setBit(mask,bit)).join(', ');
    case 'thread':return digits(cpu(sample))+' ms CPU · '+(sample.live?'no exit yet':'1,000 ms elapsed');
    case 'total':return ['One thread','Parallel','Staggered'][chosen]+' · '+digits(cpu(sumWork(schedules[chosen])))+' ms CPU · 1,000 ms wall';
  }
}
