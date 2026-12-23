import type { Lab, LabOption } from '../content/catalog-schema.ts';
import { readLab, recognize, type Language, type Mapping, type Range, type SimulationIR } from './recognizer.ts';

export type Simulation = {
  ir: SimulationIR;
  ranges: Record<Mapping, Range>;
  outcome: {
    key: string;
    status: 'opened-existing';
    compatibleReader: 'permitted' | 'blocked';
    eventIds: string[];
  } | null;
};
export type Model = { version: string; digest: string; eventIds: string[] };

export function simulate(language: Language, text: string, model: Model, validateOnly = false) {
  const parsed = recognize(language, text);
  if (!parsed.ok) return parsed;
  const key = JSON.stringify({
    adapterVersion: 1, ruleVersion: 1, packVersion: model.version, digest: model.digest, ir: parsed.value,
  });
  const value: Simulation = {
    ir: parsed.value,
    ranges: parsed.ranges,
    outcome: validateOnly ? null : {
      key, status: 'opened-existing', eventIds: [...model.eventIds],
      compatibleReader: parsed.value.share === 'none' ? 'blocked' : 'permitted',
    },
  };
  return { ok: true, value } as const;
}

export function simulateLab(lab:Lab,language:Language,text:string,model:Model,validateOnly=false) {
  const parsed=readLab(lab,language,text);
  if(!parsed.ok) return parsed;
  const key = JSON.stringify({adapterVersion:2,ruleVersion:9,packVersion:model.version,digest:model.digest,entry:model.eventIds[0],ir:parsed.ir});
  const calc=lab.calculation;
  const factor=parsed.ir.factor;
  const example=calc && 'factor'in calc && factor!==''+calc.factor.initial?undefined:lab.options[parsed.index];
  let answer:Pick<LabOption,'status'|'output'|'explanation'|'focus'>|undefined=example;
  const n=+parsed.ir.argument;
  // Derive every numeric answer, including the inputs used in worked
  // examples. Presets contribute teaching text and a focus target only.
  if (lab.calculation) {
    switch(lab.calculation.kind) {
      case 'sysdir':{
        const length=19,need=length+1;
        answer=n<need?{status:'Retry',output:'Need '+need+' · '+(need-n)+' short',focus:'bc-buffer',
          explanation:'There is no complete path. The required capacity includes room for nineteen units of text and a terminating null.'}:
          {status:n===need?'Exact fit':'Fits',output:'Length '+length+' · '+(n-need)+' spare',focus:'bc-sys32',
            explanation:'The complete directory path occupies twenty positions with the final null. The successful count excludes that null.'};
        break;
      }
      case 'slice':{
        const position=+(factor??'24'),after=32-position;
        const got=n<after?n:after;
        answer=after===0?{status:'At end',output:'ERROR_HANDLE_EOF · offset 32',focus:'ao-end',
          explanation:'The overlapped read starts at the end. This schedule reports end of file immediately. There is no pending transfer.'}:
          {status:got<n?'Short read':'Full read',output:got+' of '+n+' B · offset '+position,focus:got<n?'ao-count':'read-buffer',
            explanation:'The start reports ERROR_IO_PENDING. Completion supplies '+got+' B starting at '+position+
              (got<n?'. The file ends before the request can be filled.':'. The requested range fits within the file.')};
        break;
      }
      case 'overlap':
        answer=n===0?{status:'Incomplete',output:'ERROR_IO_INCOMPLETE · 0 ms waited',focus:'ao-timed',
          explanation:'Zero checks the operation immediately. The example read is outstanding, so there is no byte count yet.'}:
          n<18?{status:'Timed out',output:'WAIT_TIMEOUT · '+n+' ms waited',focus:'ao-expired',
            explanation:'This positive wait ends '+(18-n)+' ms before completion. The read and its storage remain outstanding.'}:
          {status:'Completed',output:'8 B · 18 ms waited',focus:'ao-count',explanation:n===18?
            'The read finishes exactly at the deadline. This model breaks the tie in favor of the completed operation.':
            'The result arrives '+(n-18)+' ms before the interval expires. The call returns when the operation completes.'};
        break;
      case 'uptime': {
        const left=n-1536;
        answer={status:left>0?'Pending':'Expired',output:left===0?'At the deadline · 0 ms left':left>0?left+' ms left':-left+' ms past the budget',
          focus:left>0?'boot-difference':'boot-budget',explanation:left>0?'The observed 1,536 ms is below the budget. The program can continue waiting.':
          left===0?'The comparison includes equality. No time remains.':'The observed 1,536 ms has already exceeded this budget.'};
        break;
      }
      case 'cells': {
        const text='GHIJKLMNOPQRSTUVWX'.slice(0,n);
        answer={status:n>18?'Short read':'Success',output:text+' · '+text.length+' copied',
          focus:n<=2?'console-coordinate':'cell-run',explanation:n>18?
          'There are 18 cells from G through X. The read succeeds and returns the available letters.':
          n<=2?'The copy stays on the first row, starting at G.':'The read crosses a row boundary and ends at '+text.at(-1)+'. Crossing rows adds no extra cell.'};
        break;
      }
      case 'port': {
        const low=n%256;
        const high=(n-low)/256;
        answer={status:low===high?'Equal bytes':'Bytes reversed',
          output:'Network bytes '+high+' · '+low,focus:high===low?'host-port':'port-bytes',
          explanation:n+' = '+high+' × 256 + '+low+'. The network field holds the high byte first. '+
            (low===high?'Both bytes are identical.':'This little-endian host holds the low byte first in the original integer.')};
        break;
      }
      case 'margin': {
        answer={status:n===2048?'At snapshot':n<2048?'Within snapshot':'Above snapshot',
          output:n===2048?'0 MiB difference':n<2048?(2048-n)+' MiB below available':(n-2048)+' MiB above available',
          focus:'memory-margin',explanation:'The captured amount is 2,048 MiB. The plan would require '+n*1048576+' bytes. Comparing them makes no reservation and gives no guarantee about a later allocation.'};
        break;
      }
      case 'span': {
        const tail=4096-+(factor??'4080');
        const pages=n<=tail?1:n<=tail+4096?2:3;
        answer={status:pages===1?'Single page':'Crosses boundary',output:n+' byte'+(n===1?'':'s')+' · '+pages+' page'+(pages===1?'':'s'),
          focus:pages===1?'page-offset':'page-span',explanation:'Starting at offset '+factor+' leaves '+tail+' B in the first page. '+
            (pages===1?'The whole range fits here.':'That leaves '+(n-tail)+' B for '+(pages===2?'the second page.':'the next two pages.'))};
        break;
      }
      case 'failure': {
        const delay=n===1?1:5;
        answer=n<=2?{status:'Restart policy',output:'Failure '+n+' · restart after '+delay+' s',focus:'service-action',
          explanation:'The selected policy entry requests a restart after '+delay*1000+' milliseconds. No service is changed.'}:
          {status:'No action',output:'Failure '+n+' · no action',focus:'action-choice',
            explanation:'This failure uses the final policy entry. Subsequent failures keep selecting that entry until the failure count resets.'};
        break;
      }
      case 'label': {
        const copied=n>8?8:n-1;
        answer={status:n>8?'Complete':'Truncated',output:'Settings'.slice(0,copied)+' · '+copied+' copied · '+(n-copied-1)+' spare',
          focus:n>8?'label-count':'label-buffer',explanation:n>8?'All eight letters fit, plus one null. Only the eight copied characters contribute to the return value.':
            'The function needs one position for a null. Only '+copied+' of the eight letters fit inside the supplied capacity.'};
        break;
      }
      case 'taskbar': {
        const total=+(factor??'40');
        const scaled=n*10000;
        const rounded=((scaled-scaled%total)/total+(scaled%total*2>=total?1:0))/100;
        answer={status:'S_OK',output:n+' of '+total+' · '+rounded+'%',focus:n===total?'progress-state':'progress-fill',
          explanation:n===total?'All tiles are complete. A separate state change removes the progress indicator.':
            'Divide '+n+' finished tiles by '+total+' total tiles and multiply by 100. The display rounds to two decimal places. '+(total-n)+(total-n===1?' tile remains.':' tiles remain.')};
        break;
      }
      case 'array': {
        answer=n<5||n>7?{status:'DISP_E_BADINDEX',output:'Index '+n+' outside 5–7',focus:'array-get',
          explanation:'The index is outside the declared bounds. Skip the output after this failed call.'}:
          {status:'S_OK',output:'Index '+n+' · value '+((n-4)*12),focus:'array-value',
            explanation:'Subtract the lower bound of five to locate this integer in the three-element sequence.'};
        break;
      }
      case 'stream': {
        const copied=n>5?5:n;
        answer={status:n>5?'S_FALSE':'S_OK',output:'ATLAS'.slice(0,copied)+' · '+copied+(n>5?' of '+n:'')+' copied · '+(5-copied)+' left',
          focus:n>5?'hresult':'read-count',explanation:n>5?'The request exceeds the five available bytes. S_FALSE reports a successful short read here.':
            'The stream can satisfy the entire request. Its position advances by the number of bytes copied.'};
        break;
      }
      case 'clusters': {
        answer={status:'Converted',output:(n*4096)+' bytes · '+(n*4)+' KiB',focus:'cluster-bytes',
          explanation:'Eight sectors per cluster times 512 bytes per sector gives 4 KiB per cluster. Multiply the supplied count by 4 KiB.'};
        break;
      }
      case 'delay': {
        const period=+(factor??'0');
        answer={status:period?'Periodic':'Armed',output:'−'+(n*10000)+' units · '+n+' ms'+(period?' · every '+period+' ms':''),focus:'due-time',
          explanation:'Each millisecond adds 10,000 intervals of 100 nanoseconds. A negative value sets the first relative delay. '+
            (period?'The requested repeat period is '+period+' ms until this timer is reset or canceled.':'A zero period requests a single signal.')};
        break;
      }
      case 'read': {
        const received=n>96?96:n;
        answer={focus:n>96?'file-system-driver':'win32',status:n>96?'Short read':'Success',
          output:n>96?'96 of '+n+' bytes read · 0 remain':received+(received===1?' byte read · ':' bytes read · ')+(96-received)+(received===95?' remains':' remain'),
          explanation:n>96?'Only 96 bytes are available. The request exceeds that by '+(n-96)+(n===97?' byte.':' bytes.')+' Use the returned count.':
            'The read advances by '+received+(received===1?' byte.':' bytes.')+' Subtract that count from the 96 bytes initially available.'};
        break;
      }
      case 'pages': {
        const bytes=''+n*4096;
        const count=(bytes.length>6?bytes.slice(0,-6)+',':'')+bytes.slice(-6,-3)+','+bytes.slice(-3);
        answer={focus:'pages',status:n===1?'Measured':'Calculated',output:count+' bytes · '+n*4+' KiB',
          explanation:'Multiply the count of '+n+' by the reported 4,096 bytes per page. The allocation granularity is a separate field.'};
        break;
      }
      case 'peek': {
        const copied=n>6?6:n;
        answer={focus:'pipe-preview',status:'Success',output:'PLANET'.slice(0,n)+' · '+copied+' copied · 6 available',
          explanation:'Copy at most '+n+' bytes to the preview. The original six bytes are still buffered because this operation only peeks.'};
        break;
      }
      case 'wait':
        answer=n<30?{status:'WAIT_TIMEOUT',output:n===0?'Immediate test · 0 ms':'Timeout at '+n+' ms',focus:'wait-result',
          explanation:'The interval ends '+(30-n)+' ms before the event is signaled. The worker stops waiting.'}:
          {status:'WAIT_OBJECT_0',output:'Signaled at 30 ms',focus:'event',
            explanation:n===30?'This model delivers the signal first when two events share a timestamp. A real deadline race can resolve differently.':
              'The event is signaled before the '+n+' ms deadline. The remaining '+(n-30)+' ms need not elapse.'};
        break;
      case 'capacity':
        answer=n===4?{status:'ERROR_SUCCESS',output:'FontScale = 125 · 4 bytes',focus:'regdata',
          explanation:'All four bytes of the sample value fit. The returned count reports the bytes stored in the buffer.'}:
          {status:'ERROR_MORE_DATA',output:'Required size = 4 bytes',focus:'regbuffer',
          explanation:'The reported capacity is '+n+' bytes. The complete value needs four. Discard this output and retry with space for all four.'};
        break;
      case 'threshold':
        answer={status:n<35?'No warning':'Warning',output:'35% is '+(n===35?'equal to ':n<35?'above ':'below ')+n+'%',focus:'battery',
          explanation:'The known charge stays at 35%. Compare it with the chosen threshold of '+n+'% using less than or equal.'};
        break;
      case 'guest':
        answer=n===4?{status:'Match',output:'Guest sees 4 · true',focus:'guest',
          explanation:'The guest reports four processors. This prediction matches the guest view.'}:
          {status:'No match',output:'Guest sees 4 · false',focus:'guest',
          explanation:'The virtual machine reports four active processors in this example. The comparison with '+n+' is false.'};
        break;
      case 'interval': {
        const units=(500000-500000%n)/n;
        const standard=n===10||n===10000;
        const output=n===10000?units+' ms':n===10?(''+units).slice(0,-3)+','+(''+units).slice(-3)+' µs':
          n===10000000?units+' whole seconds':units+' units · '+500000%n+' ticks left';
        answer={status:standard?'STATUS_SUCCESS':'Whole units',output,focus:'ticks',
          explanation:'Divide the 500,000 ticks by '+n+'. Only complete units count, with '+500000%n+' ticks left over.'};
        break;
      }
      case 'release':
        answer=n>3 ? {status:'Rejected',output:'1 unchanged · limit 4',focus:'release',
          explanation:'A total of '+(1+n)+' would exceed the maximum. The release fails without changing the initial count.'} :
          {status:'Success',output:'1 → '+(1+n)+' available',focus:'slots',
            explanation:'Add '+n+' to the initial count of one. The total fits within the four slots.'};
        break;
      case 'package':
        answer=n<33 ? {status:'ERROR_INSUFFICIENT_BUFFER',output:'33 needed · retry',focus:'pkg-query',
            explanation:'A capacity of '+n+' leaves the buffer '+(33-n)+(n===32?' element':' elements')+' short. Use the returned length when retrying.'} :
          {status:'ERROR_SUCCESS',output:'33 used · '+(n===33?'exact fit':(n-33)+' spare'),focus:'wide-buffer',
            explanation:'The output count covers 32 characters and the final zero. An allocation of '+n+' is sufficient.'};
        break;
      case 'utc': {
        const h=(n-n%3600)/3600%24,m=(n%3600-n%60)/60,s=n%60;
        const clock=(h<10?'0':'')+h+':'+(m<10?'0':'')+m+':'+(s<10?'0':'')+s;
        answer={status:'Converted',output:(n===86400?'2':'1')+' Jan 2025 · '+clock+' UTC',focus:'utc-fields',
          explanation:'The offset contributes '+(n===86400?'one day, ':'')+h+' h, '+m+' min and '+s+' s to midnight UTC. The timestamp advances by '+n*10000000+' ticks.'};
        break;
      }
      case 'text':
        answer={status:'Measured',output:'WINDOW'.slice(0,n)+' · '+9*n+' × 18 px',focus:'text-size',
          explanation:'The count selects '+n+' letters with a fixed advance of nine pixels each. This calculation uses the sample font and mapping mode.'};
        break;
      case 'refresh': {
        const periods=n+(n===1?' interval':' intervals');
        const ms=['about 16.67','about 33.33','50','about 66.67'][n-1];
        answer={status:'Requested',output:periods+' · '+ms+' ms',focus:'refresh',
          explanation:'At 60 Hz, the requested delay is '+ms+' ms before any additional rendering or queue delays.'};
        break;
      }
      case 'heap':{
        const size=+(factor??'24');
        answer={status:'Measured',output:n*size+(n*size===1?' byte for ':' bytes for ')+n+(n===1?' record':' records'),focus:'heap-size',
          explanation:'Each record needs '+size+' B. Multiply by '+n+' to find the requested block size in bytes. This excludes allocator overhead.'};
        break;
      }
      case 'region': {
        const end=n<3?3:n<5?5:8;
        const count=end-n;
        answer={status:n<3||n>4?'MEM_COMMIT':'MEM_RESERVE',
          output:count+(count===1?' page':' pages')+' · '+count*4096+' bytes',focus:'region-info',
          explanation:'Start at the beginning of page '+n+'. '+(end===8?'The run reaches the allocation boundary.':
            'Page '+end+' has a different state, so the run ends before it.')+' Count whole pages from the starting page forward.'};
        break;
      }
      case 'view': {
        const length=n||64;
        answer=n>64 ? {status:'Outside mapping',output:(n-64)+' KiB beyond the mapping',focus:'map-view',
          explanation:'The view would end at '+(64+n)+' KiB, past the 128 KiB limit. Reduce its length to 64 KiB or less.'} :
          {status:'Mapped',output:length+' KiB view · '+(64-length)+' KiB left',focus:'view-range',
            explanation:'The view begins 64 KiB into the file. Its last byte is at offset '+((64+length)*1024-1)+' counting from zero.'};
        break;
      }
      case 'packet':
        answer=n<12 ? {status:n===0?'No packet':'Wait expired',output:n+' ms · read still pending',focus:'overlapped',
          explanation:'The worker returns without a packet. The read still needs its record and buffer for another '+(12-n)+' ms.'} :
          {status:'Packet received',output:'512 bytes · key 7 · 12 ms',focus:'completion-packet',
            explanation:n===12?'This illustration delivers the packet first when the deadline coincides with completion. A real race may differ.':
              'The worker receives the 512-byte transfer count and key 7 with '+(n-12)+' ms of its wait budget unused.'};
        break;
      case 'quota':
        answer=n>6 ? {status:'Over budget',output:(n-6)+' GiB above the allowance',focus:'quota',
          explanation:n>32?'The proposed file exceeds both the 6 GiB allowance and the 32 GiB volume-wide free space.':
            'The proposal fits within 32 GiB of volume space but exceeds the current caller’s allowance.'} :
          {status:n===6?'At the limit':'Within budget',output:n+' GiB fits · '+(6-n)+' GiB left',focus:'user-space',
            explanation:'The proposal uses '+n*1073741824+' of the 6442450944 available bytes. This estimate reserves no space.'};
        break;
      case 'audio':
        answer=n>360 ? {status:'AUDCLNT_E_BUFFER_TOO_LARGE',output:(n-360)+(n===361?' frame':' frames')+' over capacity',
          focus:'render-client',explanation:'Only 360 frames fit next to the 120 already queued. A shorter request would fit. No new packet is granted.'} :
          {status:'S_OK',output:n+' granted · '+(360-n)+' spare',focus:'audio-buffer',
            explanation:'The 120 queued frames leave 360 free. Reserving '+n+' of those leaves '+(360-n)+' free until the engine consumes more data.'};
        break;
    }
  }
  if(!answer) return {ok:false as const,error:{...parsed.range,code:'OPTION',message:'Missing model.',action:'Restore the example.'}};
  const outcome=validateOnly ? null : {key,status:answer.status,output:answer.output,explanation:example?.explanation??answer.explanation,
    focus:example?.focus??answer.focus,eventIds:[...model.eventIds]};
  return {ok:true as const,value:{...parsed,outcome}};
}
export type LabResult = Extract<ReturnType<typeof simulateLab>,{ok:true}>['value'];
