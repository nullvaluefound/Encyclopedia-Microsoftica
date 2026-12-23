import { describe, expect, it } from 'vitest';
import { windowsCatalog } from '../../src/adapters/content/windows.ts';
import { CatalogSchema, type Lab } from '../../src/domain/content/catalog-schema.ts';
import { simulateLab } from '../../src/domain/simulation/engine.ts';
import { renderLab } from '../../src/domain/simulation/recognizer.ts';

type Calculation = NonNullable<Lab['calculation']>;
const data=CatalogSchema.parse(windowsCatalog);
const model={version:'tests',digest:'tests',eventIds:['first','second']};

function* inputs(calc:Calculation) {
  if(calc.kind==='interval') {
    // For a fixed quotient q, the largest positive divisor giving q is
    // floor(500000/q). Visit both ends of every such interval, including zero.
    let first=calc.min;
    while(first<=calc.max) {
      const q=Math.floor(500000/first);
      const last=q?Math.floor(500000/q):calc.max;
      yield first;
      if(last!==first)yield last;
      first=last+1;
    }
    yield 10000;
    return;
  }
  for(let n=calc.min;n<=calc.max;n++)yield n;
}

// Derive expectations independently, using host formatting in the test only.
const whole=new Intl.NumberFormat('en-US');
function expected(kind:Calculation['kind'],n:number):string {
  switch(kind) {
    case 'sysdir':{
      const length='C:\\Windows\\System32'.length;
      return n>length?'Length '+length+' · '+(n-length-1)+' spare':'Need '+(length+1)+' · '+(length+1-n)+' short';
    }
    case 'slice':return paired(kind,n,24);
    case 'overlap':return n===0?'ERROR_IO_INCOMPLETE · 0 ms waited':n>=18?'8 B · 18 ms waited':'WAIT_TIMEOUT · '+n+' ms waited';
    case 'utc': {
      const date=new Date(Date.UTC(2025,0,1,0,0,n));
      return date.getUTCDate()+' Jan 2025 · '+date.toISOString().slice(11,19)+' UTC';
    }
    case 'read':return n===1?'1 byte read · 95 remain':n===95?'95 bytes read · 1 remains':
      n<=96?n+' bytes read · '+(96-n)+' remain':'96 of '+n+' bytes read · 0 remain';
    case 'interval': {
      const q=Math.trunc(500000/n);
      if(n===10)return whole.format(q)+' µs';
      if(n===10000)return q+' ms';
      if(n===10000000)return q+' whole seconds';
      return q+' units · '+(500000-q*n)+' ticks left';
    }
    case 'pages':return whole.format(n*2**12)+' bytes · '+n*4+' KiB';
    case 'peek':return 'PLANET'.substring(0,n)+' · '+Math.min(n,6)+' copied · 6 available';
    case 'wait':return n===0?'Immediate test · 0 ms':n>=30?'Signaled at 30 ms':'Timeout at '+n+' ms';
    case 'capacity':return n<4?'Required size = 4 bytes':'FontScale = 125 · 4 bytes';
    case 'guest':return 'Guest sees 4 · '+String(n===4);
    case 'threshold':return '35% is '+(['above','equal to','below'][Math.sign(n-35)+1])+' '+n+'%';
    case 'release':return 1+n<=4?'1 → '+(1+n)+' available':'1 unchanged · limit 4';
    case 'audio': {
      const excess=120+n-480;
      return excess>0?excess+(excess===1?' frame':' frames')+' over capacity':n+' granted · '+(-excess)+' spare';
    }
    case 'package':return n===33?'33 used · exact fit':n>=33?'33 used · '+(n-33)+' spare':'33 needed · retry';
    case 'view': {
      const end=n===0?128:64+n;
      return end<=128?(end-64)+' KiB view · '+(128-end)+' KiB left':(end-128)+' KiB beyond the mapping';
    }
    case 'packet':return n>=12?'512 bytes · key 7 · 12 ms':n+' ms · read still pending';
    case 'quota':return n<=6?n+' GiB fits · '+(6-n)+' GiB left':(n-6)+' GiB above the allowance';
    case 'heap':return 24*n+' bytes for '+n+' record'+(n>1?'s':'');
    case 'region': {
      const suffix='CCCRRCCC'.slice(n);
      const count=suffix.match(/^(C+|R+)/)?.[0].length??0;
      return count+(count===1?' page':' pages')+' · '+count*4096+' bytes';
    }
    case 'delay':return '−'+n+'0000 units · '+n+' ms';
    case 'clusters':return (n*8*512)+' bytes · '+(n*8*512/1024)+' KiB';
    case 'stream':return n<=5?'ATLAS'.substring(0,n)+' · '+n+' copied · '+(5-n)+' left':'ATLAS · 5 of '+n+' copied · 0 left';
    case 'array':return n>=5&&n<=7?'Index '+n+' · value '+[12,24,36][n-5]:'Index '+n+' outside 5–7';
    case 'taskbar':return n+' of 40 · '+(100*n/40)+'%';
    case 'label':{
      const word='Settings'.substring(0,n-1);
      return word+' · '+word.length+' copied · '+Math.max(n-9,0)+' spare';
    }
    case 'failure':return 'Failure '+n+' · '+(['restart after 1 s','restart after 5 s'][n-1]??'no action');
    case 'span':{
          const count=Math.ceil((4080+n)/4096);
          return n+' byte'+(n===1?'':'s')+' · '+count+' page'+(count===1?'':'s');
        }
    case 'margin':return n===2048?'0 MiB difference':Math.abs(n-2048)+' MiB '+(n<2048?'below':'above')+' available';
    case 'port':return 'Network bytes '+(n>>>8)+' · '+(n&255);
    case 'cells':return 'ABCDEFGHIJKLMNOPQRSTUVWX'.substring(6,6+n)+' · '+Math.min(18,n)+' copied';
    case 'uptime':return n===1536?'At the deadline · 0 ms left':Math.abs(n-1536)+(n<1536?' ms past the budget':' ms left');
    case 'text':return 'WINDOW'.substring(0,n)+' · '+9*n+' × 18 px';
    case 'refresh':return n+' interval'+(n===1?'':'s')+' · '+(n===3?'50':'about '+(1000*n/60).toFixed(2))+' ms';
  }
}

// Exercise all secondary values. For the page model only lengths adjacent to
// a boundary can change the outcome. Counts are checked from the last byte.
function* criticalPairs(kind:Calculation['kind'],factor:number) {
  if(kind==='slice'){
    for(let n=1;n<=32;n++)yield n;
  }else if(kind==='span'){
    for(const n of new Set([1,8192,...[4096,8192].flatMap(edge=>[edge-factor-1,edge-factor,edge-factor+1])])){
      if(n>=1&&n<=8192)yield n;
    }
  }else if(kind==='taskbar'){
    for(let n=0;n<=40;n++)yield n;
  }else if(kind==='heap'){
    yield* [1,2,17,128,511,512];
  }else if(kind==='delay'){
    yield* [1,10000,Math.max(1,factor),factor+1];
  }else throw new Error('Add two-input coverage for '+kind);
}

const percent=new Intl.NumberFormat('en-US',{style:'percent',maximumFractionDigits:2});
function paired(kind:Calculation['kind'],n:number,f:number):string{
  if(kind==='slice'){
    const bytes='0123456789abcdef'.repeat(2).slice(f,f+n);
    return bytes.length?bytes.length+' of '+n+' B · offset '+f:'ERROR_HANDLE_EOF · offset 32';
  }
  if(kind==='heap')return n*f+' byte'+(n*f===1?'':'s')+' for '+n+' record'+(n===1?'':'s');
  if(kind==='taskbar')return n+' of '+f+' · '+percent.format(n/f);
  if(kind==='delay')return expected(kind,n)+(f?' · every '+f+' ms':'');
  if(kind==='span'){
    const lastPage=Math.floor((f+n-1)/4096);
    return n+' byte'+(n===1?'':'s')+' · '+(lastPage+1)+' page'+(lastPage?'s':'');
  }
  throw new Error('Missing expectation for '+kind);
}

describe('The continuous models are independent of worked examples',()=>{
  for(const topic of data.chapters) {
    const calc=topic.lab.calculation;
    if(!calc)continue;
    const second='factor' in calc?calc.factor:undefined;
    if(second)it(calc.kind+' supports each secondary value at critical pairs',()=>{
      const lesson={...topic.lab,options:[]};
      for(let f=second.min;f<=second.max;f++){
        for(const n of criticalPairs(calc.kind,f)){
          const text=renderLab(lesson,'csharp',String(n),String(f));
          const result=simulateLab(lesson,'csharp',text,model);
          const outcome=result.ok&&result.value.outcome;
          const target=paired(calc.kind,n,f);
          if(!outcome || outcome.output!==target)throw new Error(calc.kind+'('+n+', '+f+') expected '+target+', got '+JSON.stringify(outcome));
        }
      }
    },30000);
    it(calc.kind+' checks each value or divisor boundary',()=>{
      const lesson={...topic.lab,options:[]};
      const participants=new Set([...topic.steps.map(item=>item.from),topic.steps.at(-1)?.to]);
      let count=0;
      for(const n of inputs(calc)){
        const text=renderLab(lesson,'python',String(n));
        const result=simulateLab(lesson,'python',text,model);
        const answer=result.ok && result.value.outcome;
        const output=expected(calc.kind,n);
        if(!answer || answer.output!==output || !participants.has(answer.focus) || !answer.status || !answer.explanation) {
          throw new Error('Unexpected result for '+calc.kind+'('+n+'). Expected '+output+', got '+JSON.stringify(answer));
        }
        count++;
      }
      if(calc.kind==='interval')expect(count).toBeGreaterThan(1600);
      else expect(count).toBe(calc.max-calc.min+1);
    },30000);
  }
});
