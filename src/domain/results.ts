import type { Directory, Slice } from './content/catalog.ts';

export const sharingCases=[
  {label:'Share read',share:'read',value:'FILE_SHARE_READ',status:'opened-existing',
    output:'Another compatible reader · allowed by sharing',
    explanation:'The first handle permits read sharing. A second read request with compatible sharing can open the same file.'},
  {label:'Exclusive',share:'none',value:'0',status:'opened-existing',
    output:'Another compatible reader · blocked while open',
    explanation:'The first handle excludes a second reader until the conflicting handle closes. The original open still succeeds.'},
] as const;

// Status and output can be either a Windows symbol or a teaching label.
// Only index tokens present in the result. Mentions in the explanation
// may be counterexamples or refer to a different operation altogether.
export function outputSymbols(status:string,output:string){
  return [...new Set((status+' '+output).match(/\b(?:[A-Z][A-Z0-9]*_[A-Z0-9_]+|0x[0-9a-fA-F]{4,})\b/g)??[])];
}

export const outcomes=(slice:Slice)=>slice.chapter?.lab.options??sharingCases;
const normal=(s:string)=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ');

export function resultRows(directory:Directory){
  return Array.from(directory.slices.values()).flatMap(slice=>{
    const lab=slice.chapter?.lab;
    const calculation=lab?.calculation;
    const factor=calculation&&'factor' in calculation?calculation.factor:undefined;
    return outcomes(slice).map(option=>{
      const {label,status,output,value,explanation}=option;
      const symbols=outputSymbols(status,output);
      return {
        id:slice.id,topic:slice.label,group:slice.group,call:slice.call,helper:!!lab?.helper,
        component:'focus' in option?'component.'+option.focus:slice.anchor,
        assumption:lab?.assumption??'Open an existing local file for reading. The example assumes the first open succeeds.',
        parameter:lab?.parameter??'share mode',factor,label,status,value,output,explanation,symbols,
        text:normal([slice.call,slice.label,status,output,label,value,lab?.parameter,explanation].join(' ')),
      };
    });
  });
}

export type ResultRow=ReturnType<typeof resultRows>[number];
export type ResultTarget={query:string;topic?:string};
export function findResults(rows:ResultRow[],query:string,group:string,topic?:string){
  const q=normal(query);
  const parts=q.split(' ');
  const exact=!!q&&rows.some(row=>row.symbols.some(s=>normal(s)===q));
  const list=rows.filter(row=>(!group||row.group===group)&&(!topic||row.id===topic)&&
    (exact?row.symbols.some(s=>normal(s)===q):parts.every(word=>row.text.includes(word))));
  if(!q||exact)return list;
  const score=(row:ResultRow)=>normal(row.status)===q||normal(row.call)===q?0:
    normal(row.status+' '+row.output).includes(q)?1:row.text.includes(q)?2:3;
  return list.sort((a,b)=>score(a)-score(b));
}
