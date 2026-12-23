import type { Lab } from './content/catalog-schema.ts';

type Calculation=NonNullable<Lab['calculation']>;
type Landmark=readonly [number,string];
export type Metric={
  name:string; unit:string; value(n:number):number; landmarks:Landmark[]; note:string; log?:boolean;
};
const metric=(name:string,unit:string,value:(n:number)=>number,note:string,...landmarks:Landmark[]):Metric=>
  ({name,unit,value,landmarks,note});
const binary=(ok:boolean)=>Number(ok);
const linear=(scale:number)=>(n:number)=>scale*n;
const ceiling=(limit:number)=>(n:number)=>Math.min(n,limit);

// A teaching quantity is drawn for each input. Only the simulator produces
// the selected answer. Some charts plot a limit, a proposal or a count that
// explains the answer, rather than an API return value.
export function inspection(calc:Calculation,factor?:number):Metric{
  const other=factor??('factor'in calc?calc.factor.initial:0);
  const kind:Calculation['kind']=calc.kind;
  switch(kind){
    case 'sysdir':return metric('Returned count','',n=>n<20?20:19,
      'Below capacity 20 the count includes the required null. Once the path fits, the count excludes the null.',
      [1,'Smallest buffer'],[19,'Last retry'],[20,'Exact fit'],[21,'First spare slot']);
    case 'slice':{
      const available=32-other;
      return metric('Bytes returned','B',ceiling(available),available?
        'The 32-byte file has '+available+' B left from the chosen offset. A short read can still succeed.':
        'Every range begins at the end of the file. The model reports ERROR_HANDLE_EOF and transfers no bytes.',
        [1,'First request'],[available,'Exact fit'],[available+1,available?'First short read':'At end'],[32,'Largest request']);
    }
    case 'overlap':return metric('Time spent waiting','ms',ceiling(18),
      'An immediate poll and a positive timeout have different results. The read completes at 18 ms in this model.',
      [0,'Poll'],[1,'First finite wait'],[17,'Last timeout'],[18,'Read completed'],[19,'Time to spare']);
    case 'cells':return metric('Cells copied','',ceiling(18),
      'Two cells remain in the first row. The next two rows hold eight each.',
      [2,'End of row 1'],[3,'Row 2 begins'],[10,'End of row 2'],[18,'End of buffer'],[19,'First short read']);
    case 'read':return metric('Bytes returned','B',ceiling(96),
      'Requests can grow to 512 bytes. The file has only 96 bytes left.',
      [95,'One left'],[96,'Exact fit'],[97,'First short read']);
    case 'uptime':return metric('Time remaining','ms',n=>Math.max(0,n-1536),
      'Elapsed time is 1,536 ms. Equality counts as expired, so the first positive remainder occurs at 1,537.',
      [1535,'Over budget'],[1536,'Exact deadline'],[1537,'First with time left']);
    case 'interval':return {...metric('Whole units','',n=>Math.floor(500000/n),
      'The sample contains 500,000 ticks. Divide by the size of one unit. Any fraction is left over.',
      [10,'Microseconds'],[10000,'Milliseconds'],[500000,'One unit'],[500001,'No whole unit']),log:true};
    case 'pages':return metric('Total size','KiB',linear(4),
      'Each additional page adds four KiB. A count of 256 gives one MiB.',
      [1,'One page'],[16,'64 KiB'],[128,'Half MiB'],[256,'One MiB']);
    case 'peek':return metric('Bytes previewed','B',ceiling(6),
      'The preview can copy at most the six bytes already in the pipe. The pipe keeps those bytes.',
      [1,'First byte'],[6,'Full message'],[7,'One extra']);
    case 'wait':return metric('Elapsed wait','ms',ceiling(30),
      'The signal arrives after 30 ms. In this model it wins a tie with the deadline.',
      [0,'Immediate'],[29,'Still waiting at expiry'],[30,'Tie'],[31,'Signal first']);
    case 'capacity':return metric('Missing buffer space','B',n=>4-n,
      'Until the caller supplies all four bytes, the read reports the required size.',
      [1,'Three short'],[3,'One short'],[4,'Complete']);
    case 'guest':return metric('Prediction matches','',n=>binary(n===4),
      'One means a match, zero a mismatch. The guest sees four active processors.',
      [3,'One below'],[4,'Match'],[5,'One above'],[16,'Host count']);
    case 'threshold':return metric('Warning active','',n=>binary(n>=35),
      'One means the warning is on. The threshold rises past the fixed battery charge.',
      [34,'No warning'],[35,'Equality'],[36,'Above charge']);
    case 'release':return metric('Available after release','permits',n=>n>3?1:n+1,
      'The initial count is one. Going past the four-slot limit leaves it unchanged.',
      [1,'Add one'],[3,'Fill last slot'],[4,'Would overflow']);
    case 'audio':return metric('Newly reserved','frames',n=>n>360?0:n,
      'The model has 360 free frames. An oversized request receives no new packet.',
      [240,'Half a buffer'],[360,'Exact fit'],[361,'Rejected'],[480,'Whole buffer']);
    case 'package':return metric('Missing capacity','elements',n=>Math.max(0,33-n),
      'Thirty-two characters and a trailing null need 33 wide elements. Extra room has no further effect on the deficit.',
      [32,'No room for null'],[33,'Exact fit'],[34,'One spare']);
    case 'view':return metric('Mapped length','KiB',n=>n>64?0:n||64,
      'A length of zero maps through the end. Lengths above 64 KiB fail here, leaving no new view.',
      [0,'Through end'],[1,'Smallest explicit'],[64,'Last valid'],[65,'Outside']);
    case 'packet':return metric('Time spent waiting','ms',ceiling(12),
      'The packet arrives at 12 ms. A shorter wait can expire while the read is still pending.',
      [0,'Poll'],[11,'Before arrival'],[12,'Tie'],[13,'After arrival']);
    case 'quota':return metric('Beyond caller allowance','GiB',n=>Math.max(0,n-6),
      'The caller can use 6 GiB even though the whole volume has 32 GiB free.',
      [5,'Fits'],[6,'Quota'],[7,'Over quota'],[32,'Volume free']);
    case 'heap':return metric('Requested bytes','B',linear(other),
      'Each record adds '+other+' bytes. The amount shown excludes allocator overhead.',
      [1,'One record'],[Math.floor(4096/other),'Fits in 4 KiB'],[Math.floor(4096/other)+1,'Over 4 KiB'],[512,'Largest count']);
    case 'region':return metric('Pages in returned run','pages',n=>(n<3?3:n<5?5:8)-n,
      'The count starts at the queried page and resets as the selection enters a new run.',
      [0,'First run'],[2,'End of first run'],[3,'Reserved'],[5,'Committed again']);
    case 'text':return metric('Prefix width','px',linear(9),
      'The sample has a fixed nine-pixel advance for each character.',
      [1,'First letter'],[3,'Half the word'],[6,'Whole word']);
    case 'refresh':return metric('Nominal delay','ms',n=>Math.round(n*100000/60)/100,
      'One refresh period is one sixtieth of a second. This leaves queue and rendering time out of the estimate.',
      [1,'One period'],[3,'50 ms'],[4,'Four periods']);
    case 'utc':return metric('Seconds into UTC day','s',n=>n%86400,
      'The time of day starts again at zero when the calendar carries into 2 January.',
      [0,'Midnight'],[43200,'Noon'],[86399,'Last second'],[86400,'Next day']);
    case 'delay':return metric('First delay magnitude','ticks',linear(10000),
      'Each millisecond adds 10,000 ticks. The relative due time in the code uses a negative sign.',
      [1,'One millisecond'],[250,'Quarter second'],[1000,'One second'],[10000,'Ten seconds']);
    case 'clusters':return metric('Space in clusters','KiB',linear(4),
      'One cluster contains eight 512-byte sectors. One MiB uses 256 clusters in this example.',
      [1,'One cluster'],[256,'One MiB'],[4096,'Sixteen MiB']);
    case 'stream':return metric('Unread after copying','B',n=>Math.max(0,5-n),
      'Five bytes can be read. The position stops advancing at the end of the stream.',
      [4,'One left'],[5,'Exact fit'],[6,'Short read']);
    case 'array':return metric('Index is valid','',n=>binary(n>=5&&n<=7),
      'One marks a valid index. Only 5 through 7 produce a value in this sample array.',
      [4,'Before'],[5,'First'],[7,'Last'],[8,'After']);
    case 'taskbar':return metric('Progress','%',n=>Math.round(n*10000/other)/100,
      'Progress uses the current total of '+other+' tiles. The exercise lets you finish up to 40.',
      [0,'Empty'],[10,'Ten done'],[20,'Twenty done'],[40,'Forty done']);
    case 'label':return metric('Characters copied','letters',n=>Math.min(n-1,8),
      'One position stays available for the null terminator. Only the copied letters count.',
      [2,'One letter'],[8,'Still short'],[9,'Whole label'],[10,'One spare']);
    case 'failure':return metric('Restart requested','',n=>binary(n<=2),
      'One marks a restart. The third and later failures select the last policy entry, which takes no action.',
      [1,'First restart'],[2,'Second restart'],[3,'No action'],[4,'Reuse last entry']);
    case 'span':{
      const first=4096-other;
      return metric('Pages touched','pages',n=>Math.ceil((other+n)/4096),
        'The first page has '+first+' bytes left at offset '+other+'. The next page adds 4,096 bytes.',
        [first,'End of first page'],[first+1,'Two pages'],[first+4096,'End of second'],[first+4097,'Three pages']);
    }
    case 'margin':return metric('Plan exceeds available','MiB',n=>Math.max(0,n-2048),
      'This snapshot shows 2,048 MiB available. Compare the plan without reserving any memory.',
      [2047,'Below'],[2048,'At snapshot'],[2049,'Above']);
    case 'port':return metric('First network byte','',n=>Math.floor(n/256),
      'The first byte rises after every 256 port values. Compare the last low byte of one group with the first of the next.',
      [255,'Low byte full'],[256,'Carry'],[257,'Bytes match'],[443,'Example port']);
  }
}

export type Bounds={min:number;max:number};
export function landmarks(curve:Metric,bounds:Bounds){
  return curve.landmarks.filter(([n],i,items)=>n>=bounds.min&&n<=bounds.max&&items.findIndex(([m])=>m===n)===i);
}
export function interval(bounds:Bounds,center:number,close:boolean){
  if(!close||bounds.max-bounds.min<=24)return bounds;
  const min=Math.max(bounds.min,Math.min(center-12,bounds.max-24));
  return {min,max:min+24};
}
export function chart(curve:Metric,bounds:Bounds,close:boolean){
  const {min,max}=bounds;
  const log=!!curve.log&&!close;
  const lo=log?Math.log(min):min,hi=log?Math.log(max):max;
  const scale=(n:number)=>log?Math.log(n):n;
  const at=(fraction:number)=>{
    const amount=lo+(hi-lo)*Math.max(0,Math.min(1,fraction));
    return Math.max(min,Math.min(max,Math.round(log?Math.exp(amount):amount)));
  };
  const x=(n:number)=>(scale(n)-lo)/(hi-lo);
  const set=new Set<number>([min,max]);
  const stepCount=Math.min(192,max-min);
  for(let i=0;i<=stepCount;i++)set.add(at(i/stepCount));
  for(const [n] of landmarks(curve,bounds)){
    for(const value of [n-1,n,n+1])if(value>=min&&value<=max)set.add(value);
  }
  const points=Array.from(set).sort((a,b)=>a-b).map(n=>({n,value:curve.value(n)}));
  const top=Math.max(1,...points.map(p=>p.value));
  const y=(value:number)=>1-(log?Math.log1p(value)/Math.log1p(top):value/top);
  const sampled=points.length<max-min+1;
  return {points,top,log,x,y,at,sampled};
}
