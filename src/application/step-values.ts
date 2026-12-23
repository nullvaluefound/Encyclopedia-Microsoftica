import type { Lab } from '../domain/content/catalog-schema.ts';
import type { Trial } from './experiment.ts';

type Observation={name:string;value:string};
const show=(name:string,value:string|number):Observation=>({name,value:String(value)});

// Text for intermediate quantities only. The validated simulation is the
// sole source of status, selected outcome and final output.
export function observe(lab:Lab|undefined,run:Trial):Observation[]{
  if(!lab)return [
    show('Existing file',run.reading.secondary?.code??'Selected file'),
    show('First access','Read'),
    show('First handle shares',run.value==='read'?'Read':'Nothing'),
    show('Second reader','Requests read · also shares read'),
  ];
  const n=Number(run.value);
  const calc=lab.calculation;
  if(!calc){
    const option=lab.options[run.index];
    const selected=option?.diagram?.flatMap(row=>{
      const names=row.active.map(index=>row.cells[index]).filter(Boolean);
      return names.length?[show(row.label,names.join(' · '))]:[];
    })??[];
    return [show('Selected case',run.label),...selected];
  }
  const second=Number(run.factor);
  switch(calc.kind){
    case 'sysdir':return [show('Capacity',n),show('Path units',19),show('With null',20),
      show('Return count',n<20?'20 · required':'19 · copied'),show(n<20?'Shortfall':'Spare',Math.abs(20-n))];
    case 'slice':return [show('File size','32 B'),show('Offset',second),show('Available',32-second+' B'),
      show('Start indication',second===32?'ERROR_HANDLE_EOF':'ERROR_IO_PENDING'),show('Data supplied',Math.min(n,32-second)+' B')];
    case 'overlap':return [show('Wait interval',n+' ms'),show('Read finishes','18 ms'),
      show('Observation',n===0?'Poll':n<18?'Timeout':n===18?'Tie · completion first':'Completion'),
      show('Actual wait',Math.min(n,18)+' ms')];
    case 'cells':return [show('Buffer size','8 × 3 = 24 cells'),show('Starting offset',6),show('Remaining cells',18),
      show('Copy count',Math.min(n,18))];
    case 'port':return [show('Host value',n),show('High byte',Math.floor(n/256)),show('Low byte',n%256),
      show('Network order','High then low')];
    case 'read': {
      const copied=Math.min(96,n);
      return [show('File bytes left',96),show('Buffer capacity',512),
        show('Bytes transferred','min('+n+', 96) = '+copied),show('File bytes left after','96 − '+copied+' = '+(96-copied))];
    }
    case 'stream':return [show('Unread data','ATLAS'),show('Copied prefix','ATLAS'.slice(0,n)),show('Left',Math.max(0,5-n))];
    case 'peek':return [show('Before','PLANET'),show('Copied preview','PLANET'.slice(0,n)),show('After','PLANET')];
    case 'interval':return [show('Elapsed ticks',500000),show('Complete units',Math.trunc(500000/n)),show('Leftover ticks',500000%n)];
    case 'uptime':return [show('Start (ms)',4294966784),show('Now (ms)',4294968320),show('Elapsed (ms)',1536),
      show('Budget (ms)',n),show('Expired',n<=1536?'true':'false')];
    case 'pages':return [show('Bytes per page',4096),show('Product',n+' × 4096 = '+n*4096)];
    case 'wait':
    case 'packet':{
      const arrival=calc.kind==='wait'?30:12;
      return [show('Deadline',n+' ms'),show('Signal or completion',arrival+' ms'),
        show('First in this model',n<arrival?'Deadline':n===arrival?'Tie · delivery first':'Delivery'),
        show('Time spent waiting',Math.min(n,arrival)+' ms')];
    }
    case 'capacity':return [show('Required bytes',4),show('Supplied bytes',n),show('Short by',4-n)];
    case 'guest':return [show('Guest processor count',4),show('Matches expectation',n+' = 4 ? '+(n===4?'Yes':'No'))];
    case 'threshold':return [show('Known charge','35%'),show('Warning condition','35 ≤ '+n+' ? '+(n>=35?'Yes':'No'))];
    case 'release':return [show('Initial count',1),show('Proposed',1+n),show('Maximum',4),show('After',n>3?1:n+1)];
    case 'audio':return [show('Capacity','480 frames'),show('Already queued',120),show('Space now',360),show('Can reserve',n<=360?'Yes':'No')];
    case 'package':return [show('Name length',32),show('With terminator',33),show(n<33?'Missing elements':'Spare elements',Math.abs(n-33))];
    case 'view':return [show('Mapping end','128 KiB'),show('Start','64 KiB'),
      show('Proposed length',n===0?'64 KiB · to end':n+' KiB'),show('Proposed end',(64+(n||64))+' KiB')];
    case 'quota':return [show('Volume free','32 GiB'),show('Available to caller','6 GiB'),show('Proposed bytes',n*1073741824)];
    case 'heap':return [show('Records',n),show('Bytes per record',second),show('Requested bytes',n+' × '+second+' = '+n*second)];
    case 'region':{
      const end=n<3?3:n<5?5:8;
      return [show('Query offset',n*4096+64),show('First page',n),show('End page · excluded',end),show('Run length',end-n)];
    }
    case 'text':return [show('Letters','WINDOW'.slice(0,n)),show('Advance','9 px each'),show('Width',9*n+' px')];
    case 'refresh':return [show('Display rate','60 Hz'),show('Nominal delay',n+' × 1000 ÷ 60 ms')];
    case 'utc':return [show('Epoch for this example','1 Jan 2025 · 00:00 UTC'),show('Additional ticks',n*10000000),
      show('Full days',Math.floor(n/86400)),show('Seconds into day',n%86400)];
    case 'delay':return [show('Relative due time','−'+n*10000+' ticks'),show('Period',second?second+' ms':'Single signal')];
    case 'clusters':return [show('Sectors per cluster',8),show('Bytes per sector',512),show('Product',n+' × 8 × 512 = '+n*4096)];
    case 'array':return [show('Inclusive bounds','5 through 7'),show('Relative index',n-5),show('Read allowed',n>=5&&n<=7?'Yes':'No')];
    case 'taskbar':return [show('Fraction',n+' / '+second),show('Scale to percent','100 × '+n+' ÷ '+second),show('Unfinished',second-n)];
    case 'label':return [show('String','Settings'),show('Room before null',n-1),show('Copied','Settings'.slice(0,n-1))];
    case 'failure':return [show('Failure',n),show('Policy entry',Math.min(n,3)),show('Delay',n<=2?(n===1?1000:5000)+' ms':'No restart')];
    case 'span':return [show('Page size',4096),show('Initial offset',second),show('Last byte · inclusive',second+n-1),
      show('Last page · from zero',Math.floor((second+n-1)/4096))];
    case 'margin':return [show('Available now','2048 MiB'),show('Planned bytes',n*1048576),show('Available minus plan',(2048-n)+' MiB')];
  }
}
