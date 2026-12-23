// A probe selects a byte in a span without changing either lab input.
const pageSize=4096;
const referenceOffset=pageSize-16;

export function rangeLayout(length:number,base=referenceOffset) {
  const pages=[0,1,2].map(number=>{
    const first=Math.max(0,number*pageSize-base);
    const end=Math.min(length,(number+1)*pageSize-base);
    const count=Math.max(0,end-first);
    const offset=number===0?base:0;
    return {number,first,end,count,offset};
  });
  return pages;
}

export function locateByte(length:number,position:number,base=referenceOffset) {
  const at=Math.max(0,Math.min(length-1,Math.round(position)));
  const page=Math.floor((base+at)/pageSize);
  const offset=(base+at)%pageSize;
  return {at,page,offset};
}

export function boundaryProbes(length:number,base=referenceOffset) {
  const labels=new Map([[0,'First']]);
  for(const offset of [pageSize-base,pageSize*2-base]){
    for(const i of [offset-1,offset])if(i>0)labels.set(i,'Byte '+(i+1));
  }
  const probes=[...labels].filter(([pos])=>pos<length);
  if(!labels.has(length-1))probes.push([length-1,'Last']);
  return probes;
}

// VirtualQuery in the example starts at a byte offset of 64 within a page.
export function matchingRun(number:number) {
  const pages=[true,true,true,false,false,true,true,true];
  const limit=pages.findIndex((committed,i)=>i>number && committed!==pages[number]);
  const end=limit<0?pages.length:limit;
  return {pages,end,start:number,count:end-number};
}
