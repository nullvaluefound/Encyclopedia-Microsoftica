// This region is fictional. Addresses are byte offsets relative to one
// aligned, private allocation, with uniform read/write protection on commit.
export const pageBytes=4096;
export const historyLimit=32;
export type PageCount=2|4|8;
export type Page='Free'|'Reserved'|'Untouched'|'Resident'|'Trimmed';
export type Allocation={pages:readonly Page[];faults:number};
export type Span={offset:number;size:number};
export type MemoryOp='reserve'|'both'|'commit'|'decommit'|'touch'|'trim'|'release'|'query';
export type MemoryAction=Span&{op:MemoryOp};
export type MemoryFrame={
  after:Allocation;
  title:string;body:string;
  topic:string;component:string;source:string;
  op:MemoryOp|'start';affected:number[];changed:number[];refused:boolean;span:Span;
};
export const memoryOps={
  reserve:'Reserve all',both:'Reserve + commit',commit:'Commit',touch:'Touch',
  trim:'Trim',query:'Query page',decommit:'Decommit',release:'Release all',
} as const;
export const committed=(page:Page)=>page!=='Free'&&page!=='Reserved';
export function pageFacts(allocation:Allocation){
  const used=allocation.pages.filter(committed).length;
  const space=allocation.pages.filter(x=>x!=='Free').length;
  const working=allocation.pages.filter(x=>x==='Resident').length;
  return {space,used,working,faults:allocation.faults};
}
export function pageKind(page:Page){
  return committed(page)?'MEM_COMMIT':page==='Reserved'?'MEM_RESERVE':'MEM_FREE';
}
export function queryPage(allocation:Allocation,index:number){
  const {pages}=allocation;
  const page=pages[index];
  if(!page)return undefined;
  const state=pageKind(page);
  let end=index+1;
  while(end<pages.length){
    const next=pages[end];
    if(!next||pageKind(next)!==state)break;
    end++;
  }
  return {state,first:index,end,bytes:(end-index)*pageBytes,limited:state==='MEM_FREE',working:page==='Resident'};
}
export function addresses(length:number,span:Span){
  const {offset,size}=span;
  if(!Number.isSafeInteger(offset)||offset<0||!Number.isSafeInteger(size)||size<=0||offset+size>length*pageBytes)return [];
  const start=Math.floor(offset/pageBytes);
  const end=Math.floor((offset+size-1)/pageBytes);
  return Array.from({length:end-start+1},(_,k)=>start+k);
}
export function startPages(count:PageCount):MemoryFrame{
  return {after:{pages:Array<Page>(count).fill('Free'),faults:0},
    title:'A gap in the address space',body:'This example starts with free addresses. Reserve the block, choose a byte range and commit it. When does a page join the working set?',
    topic:'memory',component:'address-space',source:'pagestate',op:'start',affected:[],changed:[],refused:false,
    span:{offset:pageBytes-1,size:2}};
}
export function nextMemory(previous:Allocation,action:MemoryAction):MemoryFrame{
  const {op}=action;
  const pages=previous.pages;
  const all=op==='reserve'||op==='release'||op==='both';
  const offset=all?0:action.offset;
  const size=all?pages.length*pageBytes:op==='query'?1:action.size;
  const span={offset,size};
  const affected=addresses(pages.length,span);
  function result(title:string,body:string,topic:string,component:string,source:string,next?:Allocation):MemoryFrame{
    const after=next??previous;
    const changed=pages.flatMap((page,i)=>page===after.pages[i]?[]:[i]);
    return {after,title,body,topic,component,source,op,affected,refused:!next,changed,span};
  }
  if(!affected.length)return result('Outside the sample','Start inside the block and use a positive size that fits. The model has made no changes.',
    'memory','address-space','alloc');
  const free=pages[0]==='Free';
  if(op==='query'){
    const part=queryPage(previous,affected[0]??0);
    if(!part)throw Error('No query page');
    const count=part.end-part.first;
    const n=count+(count===1?' page':' pages');
    affected.splice(0,affected.length,...Array.from({length:count},(_,i)=>part.first+i));
    return result(part.state+' · '+(part.limited?'at least ':'')+n,
      'VirtualQuery rounds down to page '+part.first+' and scans forward. '+
      (part.limited?'This view ends after '+part.bytes+' bytes. More free addresses may lie beyond the model.':
        'RegionSize is '+part.bytes+' bytes here. The state, allocation and protection match. Differences in residency do not split this run.'),
      'regions','query-page','vmquery',previous);
  }
  if(op==='reserve'||op==='both'){
    if(!free)return result('Already reserved','This sample owns the address range. Commit within it or release the entire block before reserving it again.',
      'memory','allocate','alloc');
    const both=op==='both';
    return result(both?'Reserved and committed':'Reserved the block',both?
      'The allocation claims the whole range and adds commit charge. Its demand-zero pages have yet to enter the working set.':
      'The addresses are set aside. No page in the block has commit charge yet. Commit the pages before touching them.',
      'memory','allocate','alloc',{pages:pages.map(()=>both?'Untouched':'Reserved'),faults:previous.faults});
  }
  if(free)return result('No reservation','Reserve the block before changing or accessing its pages. This teaching model stops the action before any access.',
    'regions','page-state','pagestate');
  if(op==='release'){
    return result('Returned the address range','The model passes the original base, size zero and MEM_RELEASE. Windows releases the entire allocation, including any remaining committed pages.',
      'vm-decommit','vm-give-back','vmfree',{pages:pages.map(()=>'Free'),faults:previous.faults});
  }
  const hits=pages.filter((_,i)=>affected.includes(i));
  const n=affected.length;
  const target=n+(n===1?' page':' pages');
  const update=(apply:(page:Page)=>Page,faults=0):Allocation=>({
    pages:pages.map((page,i)=>affected.includes(i)?apply(page):page),faults:previous.faults+faults,
  });
  if(op==='commit'){
    const count=hits.filter(x=>x==='Reserved').length;
    return result('Commit · '+target,'The byte range covers '+target+'. Added '+count*4+' KiB of commit charge. Already committed pages keep their data and residency.',
      'vm-commit','vm-new-pages','alloc',update(page=>page==='Reserved'?'Untouched':page));
  }
  if(op==='decommit'){
    const count=hits.filter(committed).length;
    return result('Decommit · '+target,'MEM_DECOMMIT affects every page touched by this byte range. It removes '+count*4+' KiB of commit charge and discards the affected data. The addresses remain reserved.',
      'vm-decommit','vm-drop','vmfree',update(()=>'Reserved'));
  }
  if(op==='trim'){
    const count=hits.filter(page=>page==='Resident').length;
    return result(count?'Removed from the working set':'No resident page selected',
      'The model simulates a memory manager decision. It removes '+count*4+' KiB from the working set and keeps the commit charge. Assume the transition pages remain in RAM.',
      'working-set','working-set','residency',update(page=>page==='Resident'?'Trimmed':page));
  }
  if(!hits.every(committed))return result('Access prevented','At least one selected page is only reserved. Reading it would raise an access violation. The model checks the whole range in advance and leaves it unchanged.',
    'regions','page-state','pagestate');
  const first=hits.filter(page=>page==='Untouched').length;
  const again=hits.filter(page=>page==='Trimmed').length;
  const faults=first+again;
  return result(faults?'Touch · '+faults+(faults===1?' soft fault':' soft faults'):'Already in the working set',
    'The sample reads one byte per selected page. '+(first?first+' demand-zero. ':'')+
    (again?again+' recovered from transition without a disk read. ':'')+
    (n-faults?n-faults+' already resident. ':'')+'The commit charge stays the same.',
    'working-set',faults?'page-fault':'working-set','residency',update(()=>'Resident',faults));
}

export type MemoryPlan={count:PageCount;actions:MemoryAction[];span:Span;page:number};
export function plan(name:'Boundary'|'Residency'|'Cleanup'|'Query'|'Empty',arg=0):MemoryPlan{
  const action=(op:MemoryOp,offset=0,size=pageBytes):MemoryAction=>({op,offset,size});
  const span={offset:pageBytes-1,size:2};
  switch(name){
    case 'Empty':return {count:4,actions:[],span,page:0};
    case 'Boundary':{
      const size=[1,2,4098].includes(arg)?arg:2;
      return {count:4,span:{...span,size},page:0,actions:[
        action('reserve'),action('commit',span.offset,size),action('touch',span.offset,size),
        action('query',0),action('decommit',span.offset,size),action('release'),
      ]};
    }
    case 'Residency':{
      const page=Number.isInteger(arg)&&arg>=0&&arg<3?arg:0;
      return {count:4,page,span:{offset:page*pageBytes,size:1},actions:[
        action('both'),action('touch',pageBytes,2*pageBytes),action('trim',2*pageBytes,1),
        action('touch',2*pageBytes,1),action('decommit',pageBytes,1),action('commit',pageBytes,1),action('touch',pageBytes,1),
      ]};
    }
    case 'Cleanup':return {count:4,page:1,span:{offset:8191,size:2},actions:[
      action('both'),action('touch',0,4*pageBytes),arg===2?action('release'):arg===1?action('decommit',0,4*pageBytes):action('decommit',8191,2),
    ]};
    case 'Query':{
      const page=Number.isInteger(arg)&&arg>=0&&arg<8?arg:0;
      return {count:8,page,span:{offset:page*pageBytes+64,size:1},actions:[
        action('both'),action('decommit',3*pageBytes,2*pageBytes),action('query',page*pageBytes+64),
      ]};
    }
  }
}
export function memoryTrace(current:MemoryPlan){
  const initial=startPages(current.count);
  const steps=[initial];
  let step=initial;
  for(const action of current.actions.slice(0,historyLimit)){
    step=nextMemory(step.after,action);
    steps.push(step);
  }
  return steps;
}
