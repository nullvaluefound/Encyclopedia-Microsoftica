import type { ReactNode } from 'react';
import { tokens } from '../../application/snippet.ts';
import type { Fragment } from '../../application/comparison.ts';

import { syntaxCues } from '../../application/syntax-guide.ts';

export function languageGuide(fragment:Fragment){
  const cue=syntaxCues(fragment)[0];
  return cue?<><code>{cue.code}</code> · {cue.note}</>:<>Follow the marked input to the operation.</>;
}

export function marked(fragment:Pick<Fragment,'text'|'marks'>) {
  const {text,marks}=fragment;
  const parts:ReactNode[]=[];
  const syntax=tokens(text);
  const boundaries=[...new Set([0,text.length,...syntax.flatMap(r=>[r.from,r.to]),...marks.flatMap(m=>[m.start,m.end])])]
    .filter(index=>!marks.some(m=>(m.role==='argument'||m.role==='syntax')&&m.start<index&&index<m.end))
    .sort((a,b)=>a-b);
  let token=0;
  for(const [i,from] of boundaries.entries()){
    const to=boundaries[i+1];
    if(to===undefined)break;
    while(token<syntax.length && (syntax[token]?.to??0)<=from)token++;
    const word=syntax[token];
    const role=marks.find(mark=>mark.start<=from && mark.end>=to)?.role;
    const body=text.slice(from,to);
    parts.push(role ? <mark key={from} data-mark={role}>{body}</mark> :
      word && word.from<=from ? <span key={from} className={`syntax-${word.tone}`}>{body}</span> : body);
  }
  return parts;
}
