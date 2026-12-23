// A small ready-queue exercise, separate from actual Windows traces.
// The tick, time slice, workload, initial queue order and point of wakeup
// are illustrative. No host scheduler or thread state is consulted.
export type Thread='A'|'B'|'C';
export const names=['A','B','C'] as const;
export type Slots<T>=Record<Thread,T>;
export type Level=7|8|9;
export type Parameters={
  cpu:1|2;worker:Level;peer:Level;input:Level|16;
  slice:2|3|4;wake:number;burst:0|2;
};
export const presets={
  Wake:{cpu:1,worker:8,peer:8,input:8,slice:3,wake:2,burst:2},
  Rotate:{cpu:1,worker:8,peer:8,input:8,slice:2,wake:0,burst:0},
  Wait:{cpu:1,worker:7,peer:8,input:9,slice:3,wake:4,burst:0},
  Parallel:{cpu:2,worker:8,peer:8,input:8,slice:3,wake:2,burst:2},
} as const satisfies Record<string,Parameters>;
export const baseWork:Slots<number>={A:5,B:4,C:5};
export const maxWake=8;
export const slotCount=14;
type Role='ready'|'running'|'waiting'|'finished';
type Snapshot={base:number;priority:number;role:Role;remaining:number;used:number;ready:number;wait:number;cpu:number|null;left:number};
type ThreadState={id:Thread;level:number;base:number;remaining:number;used:number;ready:number;wait:number;left:number};
type Reason='start'|'preempt'|'wake'|'rotate'|'done'|'expire'|'boost'|'run'|'idle'|'lower';
type Note={reason:Reason;text:string;component:string;source:string};
export type Tick={
  time:number;threads:Slots<Snapshot>;running:(Thread|null)[];ready:Thread[];
  changes:Note[];used:number;
};

function worker(id:Thread,base:number):ThreadState{
  return {id,level:base,base,remaining:baseWork[id],used:0,ready:0,wait:0,left:0};
}

export function dispatchTimeline(p:Parameters):Tick[]{
  const pool={A:worker('A',p.worker),B:worker('B',p.peer),C:worker('C',p.input)};
  const wake=Math.max(0,Math.min(maxWake,Number.isInteger(p.wake)?p.wake:2));
  const queue:ThreadState[]=[pool.A,pool.B];
  const cpus:(ThreadState|null)[]=p.cpu===2?[null,null]:[null];
  const ticks:Tick[]=[];
  // Finish the previous tick before selecting the next. Stable sorting keeps
  // arrival order for equals. Tied victims use the higher CPU number.
  for(let time=0;time<slotCount+maxWake;time++){
    const changes:Note[]=[];
    const note=(reason:Reason,text:string,component:string,source='scquant')=>changes.push({reason,text,component,source});
    const expired:ThreadState[]=[];
    for(const [i,w] of cpus.entries()){
      if(!w)continue;
      if(!w.remaining){
        cpus[i]=null;
        note('done',w.id+' has finished its work. CPU '+i+' is available.','sc-switch');
      }else if(!w.left){
        cpus[i]=null;
        expired.push(w);
        if(w.level>w.base){
          w.level--;
          note('lower',w.id+' used a full slice. Its priority drops to '+w.level+' toward base '+w.base+'.','sc-dynamic','scboost');
        }else note('expire',w.id+' used a full slice and joins the back of its priority queue.','sc-slice');
      }
    }
    if(time===wake){
      const c=pool.C;
      c.level=c.base+(c.base<16?p.burst:0);
      queue.push(c);
      note('wake','C’s wait ends. It can compete for time at priority '+c.level+'.','sc-ready');
      if(c.level!==c.base)note('boost','The sample adds two temporary levels for input. C’s base stays '+c.base+'.','sc-dynamic','scboost');
      else if(c.base===16)note('boost','Base 16 is outside the range for this boost.','sc-dynamic','scboost');
    }
    if(!time)note('start','A and B are ready.'+(wake?' C cannot run until tick '+wake+', regardless of priority.':' C is ready too.'),'sc-ready');
    queue.push(...expired);
    const order=()=>queue.sort((a,b)=>b.level-a.level);
    function take(i:number){
      const chosen=queue.shift();
      if(!chosen)return;
      cpus[i]=chosen;
      chosen.left=p.slice;
      const tie=queue.some(w=>w.level===chosen.level);
      const wasDue=expired.includes(chosen);
      note(tie?'rotate':'run',
        wasDue&&ticks.at(-1)?.running[i]===chosen.id&&(!queue[0]||queue[0].level<chosen.level)?
          chosen.id+' keeps CPU '+i+' for another slice. No ready peer has equal or higher priority.':
          'CPU '+i+' takes '+chosen.id+' at priority '+chosen.level+(tie?' by arrival order.':' from the ready queue.'),
        tie?'sc-slice':'scheduler',tie?'threads':'scquant');
    }
    order();
    for(let i=0;i<cpus.length;i++)if(!cpus[i])take(i);
    let next=queue[0];
    while(next){
      let victim=-1;
      let lowest=next.level;
      for(const [i,w] of cpus.entries())if(w&&w.level<next.level&&w.level<=lowest){victim=i;lowest=w.level;}
      const outgoing=cpus[victim];
      if(!outgoing)break;
      note('preempt',next.id+' preempts '+outgoing.id+' on CPU '+victim+' with '+outgoing.left+
        (outgoing.left===1?' tick':' ticks')+' left in its slice. The higher priority wins immediately in this model.','preemption','threads');
      outgoing.left=0;
      queue.push(outgoing);
      take(victim);
      order();
      next=queue[0];
    }
    if(cpus.every(t=>!t)&&!queue.length&&time>=wake)break;
    if(!changes.length){
      const runners=cpus.filter((w):w is ThreadState=>!!w);
      if(runners.length)note('run',runners.map(w=>w.id).join(' and ')+(runners.length===1?' continues':' continue')+
        ' in the current slice. No higher-priority thread is ready.','sc-slice');
      else note('idle','No thread is ready. The model waits for the input.','sc-blocked');
    }
    function snapshot(w:ThreadState):Snapshot{
      const cpu=cpus.indexOf(w);
      const role:Role=w.remaining===0?'finished':w===pool.C&&time<wake?'waiting':cpu>=0?'running':'ready';
      return {base:w.base,priority:w.level,role,cpu:cpu>=0?cpu:null,left:cpu>=0?w.left:0,
        remaining:w.remaining,used:w.used,ready:w.ready,wait:w.wait};
    }
    const threads={A:snapshot(pool.A),B:snapshot(pool.B),C:snapshot(pool.C)};
    ticks.push({time,threads,running:cpus.map(w=>w?.id??null),ready:queue.map(w=>w.id),
      changes,used:names.reduce((total,id)=>total+threads[id].used,0)});
    for(const id of names){
      const w=pool[id];
      switch(threads[id].role){
        case 'waiting':w.wait++;break;
        case 'ready':w.ready++;break;
        case 'running':w.left--;w.used++;w.remaining--;break;
        case 'finished':break;
      }
    }
  }
  return ticks;
}

export function totals(ticks:readonly Tick[]){
  return names.map(id=>{
    const list=ticks.filter(tick=>tick.threads[id].role==='running');
    return {id,first:list[0]?.time??-1,finish:(list.at(-1)?.time??-1)+1,used:list.length,
      delay:ticks.filter(tick=>tick.threads[id].role==='ready').length,
      waiting:ticks.filter(tick=>tick.threads[id].role==='waiting').length};
  });
}

export function firstDifference(a:readonly Tick[],b:readonly Tick[]){
  for(let i=0;i<Math.max(a.length,b.length);i++)if(a[i]?.running.join('|')!==b[i]?.running.join('|'))return i;
  return -1;
}
