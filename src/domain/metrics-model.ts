import type {Drawing} from './illustration.ts';

export const queries=[
  [{name:'East',available:true},{name:'West',available:true}],
  [{name:'East',available:true},{name:'West',available:false}],
  [{name:'East',available:false}],
] as const;

export const readings=[
  {status:'NEW_DATA',value:0},
  {status:'VALID_DATA',value:7},
  {status:'NO_INSTANCE',value:null},
] as const;
export const fields=[
  {format:'LONG',member:'longValue',value:'42'},
  {format:'LARGE',member:'largeValue',value:'42'},
  {format:'DOUBLE',member:'doubleValue',value:'42.0'},
] as const;
export const jobSamples=[{time:0,count:40},{time:2,count:60},{time:5,count:140},{time:6,count:160}] as const;
export const depths=[[5,5,5,5],[2,2,14,2],[3,5,7,9]] as const;

export function rateBetween(start:number,end:number){
  const earlier=jobSamples[start],later=jobSamples[end];
  if(!earlier||!later||start>=end)return;
  const jobs=later.count-earlier.count,seconds=later.time-earlier.time;
  return {earlier,later,jobs,seconds,rate:jobs/seconds};
}

export function summary(values:readonly number[]){
  const sum=values.reduce((a,b)=>a+b,0);
  return {sum,min:Math.min(...values),max:Math.max(...values),mean:sum/values.length};
}

export function metricsResult({scene,chosen}:Drawing<'metrics'>){
  switch(scene){
    case 'query':{
      const batch=queries[chosen];
      return batch.filter(item=>item.available).length+' of '+batch.length+' available';
    }
    case 'validity':{
      const {status,value}=readings[chosen];
      return status+' · '+(value===null?'leave gap':'plot '+value);
    }
    case 'rate':{
      const change=rateBetween(chosen,3);
      return change&&change.jobs+' jobs / '+change.seconds+' s · '+change.rate+' jobs/s';
    }
    case 'format':return fields[chosen].member+' · '+fields[chosen].value;
    case 'stats':{
      const {min,max,mean}=summary(depths[chosen]);
      return 'Min '+min+' · Max '+max+' · Mean '+mean;
    }
  }
}
