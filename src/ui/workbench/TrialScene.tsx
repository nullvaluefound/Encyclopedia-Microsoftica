import type { Lab } from '../../domain/content/catalog-schema.ts';
import type { Trial } from '../../application/experiment.ts';
import { Icon } from './Icon';
import { Visual } from './ModelVisual';

function Sharing({trial,phase}:{trial:Trial;phase:number}){
  const allowed=trial.value==='read';
  return <div className="share-scene" data-allows={allowed} data-phase={phase}>
    <div className="file-target">
      <Icon name="folder" size={21}/><code>{trial.reading.secondary?.code}</code>
    </div>
    <div className="readers">
      <div><span><Icon name="check" size={15}/></span>First reader<b>Handle open</b></div>
      <div><span><Icon name={allowed?'check':'close'} size={15}/></span>Second reader<b>{allowed?'Allowed':'Blocked'}</b></div>
    </div>
  </div>;
}

function Transfer({kind,n,phase}:{kind:'read'|'peek'|'stream';n:number;phase:number}){
  const label=kind==='peek'?'Pipe':kind==='read'?'File':'Stream';
  const source=kind==='peek'?'PLANET':kind==='stream'?'ATLAS':'';
  const available=source.length||96;
  const copied=Math.min(n,available);
  const left=kind==='peek'?available:available-copied;
  const total=source?8:96;
  const count=source?8:12;
  // Each lane covers the same interval of bytes in the source and target.
  // A partially filled lane is important for requests like 1, 95 and 97.
  function slots(amount:number,target:boolean){
    return <div className="byte-slots" aria-hidden="true">{Array.from({length:count},(_,i)=>{
      const fraction=Math.max(0,Math.min(1,(amount/total)*count-i));
      const moving=i<copied*count/total;
      return <div key={String(i)} data-used={fraction>0} data-copy={moving} data-target={target}>
        <i style={{width:fraction*100+'%'}}/>
        {target&&moving&&<span style={{animationDelay:'calc('+80*i+'ms / var(--trial-speed))'}}>{source[i]}</span>}
        <b>{fraction>0?source[i]:target&&source&&i<n?'–':''}</b>
      </div>;
    })}</div>;
  }
  return <div className="byte-scene" data-phase={phase}>
    <div className="bar"><span>{label} · {available} B</span>
      <b>{phase===3?left+' B left':n+' B requested'}</b></div>
    {slots(available,false)}
    <div className="byte-path"><span>{source?'1 B per slot':'8 B per slot'}</span></div>
    {slots(copied,true)}
    <div className="bar"><span>Destination · {copied} B</span>
      <small>{kind==='peek'?'Source retained':copied<n?'Short read':'Full request'}</small></div>
  </div>;
}

function Wait({n,limit,phase}:{n:number;limit:12|30;phase:number}){
  const total=Math.max(n,limit)*1.08;
  const elapsed=Math.min(limit,n);
  const progress=elapsed/total*100+'%';
  const name=limit===12?'Packet':'Signal';
  return <div className="wait-scene" data-phase={phase}>
    <div className="bar"><span>Timeout</span><b>{n} ms</b></div>
    <div className="race-lane">
      <i style={{width:progress}}/>
      <em style={{left:n/total*100+'%'}}/>
    </div>
    <div className="bar"><span>{name}</span><b>{limit} ms</b></div>
    <div className="race-lane">
      <i style={{width:progress}}/>
      <em style={{left:limit/total*100+'%'}}/>
    </div>
    <div className="bar"><small>Elapsed · {elapsed} ms</small>
      <strong>{n===limit?'Tie · '+name+' first':n<limit?'Deadline first':name+' first'}</strong>
    </div>
  </div>;
}

export function TrialScene({lab,trial,phase}:{lab:Lab|undefined;trial:Trial;phase:number}){
  if(!lab)return <Sharing trial={trial} phase={phase}/>;
  const kind=lab.calculation?.kind;
  const n=Number(trial.value);
  if(kind==='read'||kind==='peek'||kind==='stream')return <Transfer kind={kind} n={n} phase={phase}/>;
  if(kind==='wait'||kind==='packet')return <Wait n={n} limit={kind==='wait'?30:12} phase={phase}/>;
  return <div className="model-picture" data-phase={phase}>
    <Visual lab={lab} choice={trial}/>
  </div>;
}
