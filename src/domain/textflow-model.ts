import type {Drawing} from './illustration.ts';

export const lengths=[6,2,3] as const;
export const endings=[2,0,1] as const;
export const sizes=[3,2,4] as const;
export const marks=[1,0,2] as const;
export const groups=[
  {label:'A',units:['0041']},
  {label:'G clef',units:['D834','DD1E']},
  {label:'B',units:['0042']},
] as const;

export const measure=(text:string)=>({width:text.trimEnd().length*8,all:text.length*8});
export const caretX=(at:number,trail:boolean)=>(at+Number(trail))*8;
export function wrapText(policy:0|1|2,cells:number){
  const line='WINDOWS NT';
  const lines:string[]=[];
  if(policy===2||cells>=line.length)lines.push(line);
  else if(policy===0)lines.push('WINDOWS','NT');
  else if(cells===7)lines.push('WINDOWS','NT');
  else for(let start=0;start<line.length;start+=cells)lines.push(line.slice(start,start+cells));
  const excess=Math.max(0,...lines.map(l=>measure(l).width-cells*8));
  return {lines,excess,summary:lines.length+(lines.length===1?' line':' lines')+' · '+(excess?excess+' DIPs over':'fits')};
}

export function textflowResult({scene,chosen}:Drawing<'textflow'>){
  switch(scene){
    case 'box':return lengths[chosen]+' positions · '+lengths[chosen]*8+' DIPs';
    case 'spaces':{
      const result=measure('NT'+' '.repeat(endings[chosen]));
      return 'Width '+result.width+' · inclusive '+result.all;
    }
    case 'breaking':return wrapText(chosen,4).summary;
    case 'runs':{
      const spare=sizes[chosen]-groups.length;
      return groups.length+' needed · '+(spare===0?'exact fit':spare<0?'short by '+-spare:spare+' spare');
    }
    case 'caret':{
      const x=caretX(marks[chosen],false);
      return 'Local x '+x+' · surface x '+(x+24);
    }
  }
}
