import { Fragment } from 'react';

export function BreakableName({name}:{name:string}) {
  // Keep technical names intact for search, selection and accessible text.
  // If a label needs two lines, prefer a transition between words.
  const parts=name.split(/(?<=[a-z0-9])(?=[A-Z][a-z])|(?<=_)|(?<=::)/);
  if(parts.length<2)return name;
  let offset=0;
  return <>{parts.map(part=>{
    offset+=part.length;
    return <Fragment key={offset}>{part}{offset<name.length&&<wbr/>}</Fragment>;
  })}</>;
}
