import {useState} from 'react';
import {bits,controls,cpu,digits,levels,samples,schedules,schedtimeResult,setBit,sumWork,workers,type Slice} from '../../domain/schedtime-model.ts';
import type {Drawing} from '../../domain/illustration.ts';
import {ExploreOptions,Probe,Readout} from './FigureControls';
import '../styles/schedtime-figures.css';

type Picture=Drawing<'schedtime'>;
type Choice={chosen:Picture['chosen']};

function Owner({chosen}:Choice){
  const [field,choose]=useState(0);
  const by=field?'tid':'pid';
  const key=workers[chosen][by];
  const matched=workers.filter(row=>row[by]===key);
  return <>
    <div className="sc-workers">
      <div><span>Worker</span><span>TID</span><span>PID</span></div>
      {workers.map((row,i)=><div key={row.tid} data-match={row[by]===key}>
        <span>{i===chosen?'▸ ':''}{row.label}</span>
        <b data-key={field===1&&row.tid===key}>{row.tid}</b>
        <b data-key={field===0&&row.pid===key}>{row.pid}</b>
      </div>)}
    </div>
    <ExploreOptions title="Find the same identifier" labels={['Process','Thread']} active={field} choose={choose}/>
    <Readout label={by.toUpperCase()+' '+key+' · '+matched.map(row=>row.label).join(' + ')}>
      {field?'The selected thread ID belongs to a single live thread.':
        matched.length>1?'Two workers belong to this process. Check their individual thread IDs.':
        'Only the helper belongs to this process among the prepared rows.'}
    </Readout>
  </>;
}

function Boost({chosen}:Choice){
  const [step,choose]=useState(0);
  const control=controls[chosen];
  const curve=levels(control);
  const priority=curve[step]??control.base;
  const points=['Ready','+1 slice','+2 slices'];
  return <>
    <div className="sc-boost">
      {curve.map((value,i)=><div key={points[i]} data-active={i===step}>
        <b>{value}</b>
        <i style={{height:value*3}}/>
        <span>{points[i]}</span>
      </div>)}
    </div>
    <ExploreOptions title="Completed slices of this worker" labels={['Ready','One slice','Two slices']} active={step} choose={choose}/>
    <Readout label={'Dynamic '+priority+' · base '+control.base}>
      {control.disabled?'Boosts are disabled for this worker.':control.base>=16?'Base priority 16 is outside the range for normal boosts.':
        step===2?'The temporary increase is gone. The control still permits future boosts.':
        step===1?'A completed slice reduces this example’s boost by one level.':
        'An illustrative boost of two levels follows this completed wait. The query reports the control only.'}
    </Readout>
  </>;
}

function Affinity({chosen}:Choice){
  const [bit,choose]=useState(0);
  const {group,mask}=workers[chosen];
  const enabled=setBit(mask,bit);
  return <>
    <b>Group {group} · mask 0x{mask.toString(16).toUpperCase().padStart(2,'0')}</b>
    <div className="sc-mask">
      {bits.slice().reverse().map(n=><div key={n} data-active={n===bit} data-set={setBit(mask,n)}>
        <span>CPU {n}</span><b>{setBit(mask,n)?1:0}</b><span>× {1<<n}</span>
      </div>)}
    </div>
    <ExploreOptions title="Probe an affinity bit" labels={bits.map(n=>'Bit '+n)} active={bit} choose={choose}/>
    <Readout label={'Group '+group+' · CPU '+bit+(enabled?' included':' outside mask')}>
      {'Bit '+bit+(enabled?' contributes '+(1<<bit)+' to the mask.':' is clear.')} This is a group-relative number. It gives no live execution location.
    </Readout>
  </>;
}

function WorkBar({row,active,label}:{row:Slice;active:boolean;label:string}){
  return <div className="sc-work" data-active={active}>
    <span>{label}</span>
    <div aria-hidden="true"><i style={{width:row.user/10+'%',marginInlineStart:row.start/10+'%'}}/><i style={{width:row.kernel/10+'%'}}/></div>
    <b>{cpu(row)} ms</b>
  </div>;
}

function Legend(){
  return <div className="sc-legend"><span>User</span><span>Kernel</span><span>1,000 ms scale</span></div>;
}

function ThreadTime({chosen}:Choice){
  const [field,choose]=useState(0);
  const row=samples[chosen];
  const time=field===1?row.kernel:row.user;
  return <>
    <div className="figure-pair">
      <div data-active={field===0}>User<b>{row.user} ms</b></div>
      <div data-active={field===1}>Kernel<b>{row.kernel} ms</b></div>
    </div>
    <WorkBar label="CPU" row={row} active={field<2}/>
    <Legend/>
    <ExploreOptions title="Inspect a timing field" labels={['User','Kernel','Elapsed']} active={field} choose={choose}/>
    {field===2?<Readout label={row.live?'Sample time − creation time':'Exit time − creation time'}>
      {row.live?'The exit field is undefined. The viewer sampled one second after creation.':'The thread exited 1,000 ms after creation.'} {1000-cpu(row)} ms of the interval fall outside its CPU total.
    </Readout>:<Readout label={digits(time*10000)+' intervals ÷ 10,000 = '+time+' ms'}>
      Each interval represents 100 nanoseconds. The bar groups accumulated durations by mode, regardless of running order.
    </Readout>}
  </>;
}

function ProcessTime({chosen}:Choice){
  const [focus,choose]=useState(0);
  const rows=schedules[chosen];
  const row=rows[focus-1];
  const current=row??sumWork(rows);
  return <>
    <b>Example schedule · one second</b>
    {rows.map((slice,i)=><WorkBar key={slice.start} label={'T'+(i+1)} row={slice} active={!focus||focus===i+1}/>)}
    <Legend/>
    <ExploreOptions title="Count CPU contributions" labels={['Total',...rows.map((_,i)=>'T'+(i+1))]} active={focus} choose={choose}/>
    <Readout label={digits(current.user)+' user + '+current.kernel+' kernel = '+digits(cpu(current))+' ms'}>
      {row?'T'+focus+' runs from '+row.start+' to '+(row.start+cpu(row))+' ms in this example.':
        chosen===1?'The workers overlap on separate processors. One second of wall time contains 1.5 seconds of CPU work.':
        chosen===2?'This staggered pair adds up to the same totals as the single worker. The aggregate fields hide the order.':
        'The one worker contributes all the CPU time. The aggregate fields alone do not establish the worker count.'}
    </Readout>
  </>;
}

export function SchedTimeFigure({picture}:{picture:Picture}){
  const Component={owner:Owner,boost:Boost,affinity:Affinity,thread:ThreadTime,total:ProcessTime}[picture.scene];
  return <div className="schedtime-figure"><Probe summary={schedtimeResult(picture)}>
    <Component chosen={picture.chosen}/>
  </Probe></div>;
}
