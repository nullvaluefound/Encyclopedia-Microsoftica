import type { CallGuide } from './content/catalog-schema.ts';
import type { Language, Range } from './simulation/recognizer.ts';

export type MappedParameter=CallGuide['args'][number]&{range?:Range;code?:string};

// The recognizer must accept the whole example before this source view
// is used. These offsets only control highlighting, never evaluation.
function span(text:string,start:number,end:number):Range|undefined {
  while(start<end&&/\s/.test(text[start]??''))start++;
  while(end>start&&/\s/.test(text[end-1]??''))end--;
  if(start===end)return;
  const before=text.slice(0,start).split(/\r\n|\r|\n/);
  return {start,end,line:before.length,column:(before.at(-1)?.length??0)+1};
}

function operands(text:string,call:Range,language:Language){
  let index=call.end;
  while(index<text.length&&/\s/.test(text[index]??''))index++;
  const ranges:Range[]=[];
  if(text[index]!=='('){
    // The PowerShell teaching function is called using command syntax.
    // Projected property reads in the other excerpts take no arguments.
    if(language==='powershell'&&text[index]==='$'&&!/[\r\n]/.test(text.slice(call.end,index))){
      const length=text.slice(index).match(/^\$[A-Za-z_]\w*/)?.[0].length??0;
      const arg=span(text,index,index+length);
      if(arg)ranges.push(arg);
    }
    return ranges;
  }
  let start=index+1;
  let depth=1;
  let quoted=false;
  for(index++;index<text.length;index++){
    const ch=text[index]??'';
    if(ch==='"')quoted=!quoted;
    if(quoted)continue;
    if('([{'.includes(ch))depth++;
    if(')]}'.includes(ch))depth--;
    if(depth===0||depth===1&&ch===','){
      const arg=span(text,start,index);
      if(arg)ranges.push(arg);
      else if(depth!==0)return;
      if(depth===0)return ranges;
      start=index+1;
    }
  }
}

export function mapParameters(binding:CallGuide,language:Language,text:string,call:Range):MappedParameter[]|undefined {
  const projection=language==='c'?undefined:binding.shortened?.[language];
  const names=Array.isArray(projection)?projection:undefined;
  const shown=typeof projection==='number'?projection:names?.length;
  if(shown!==undefined&&shown>=binding.args.length)return;
  if(names){
    const visible=binding.args.filter(arg=>names.includes(arg.name));
    if(visible.length!==names.length||visible.some((arg,i)=>arg.name!==names[i]))return;
  }
  const ranges=operands(text,call,language);
  if(!ranges||ranges.length!==(shown??binding.args.length))return;
  return binding.args.map((part,i)=>{
    const range=ranges[names?names.indexOf(part.name):i];
    return range?{...part,range,code:text.slice(range.start,range.end)}:{...part};
  });
}
