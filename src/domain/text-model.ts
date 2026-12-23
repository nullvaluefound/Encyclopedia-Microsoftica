import type { Drawing } from './illustration.ts';

type Index=0|1|2;
export const words=['CAT','','WINDOW'] as const;
export const inputBytes=['41','E2','82','AC','00'] as const;
export const codes=['0041','20AC','0000'] as const;
export const symbols=['A','€','NUL'] as const;
export const biases=[300,0,-330] as const;
export function textUnits(long:boolean,chosen:Index){
  const data=long?['A','NUL','B'].slice(0,chosen+1):[...words[chosen]];
  return {data,units:data.length,bytes:data.length*2,first:long?1:data.length};
}
export function conversion(chosen:Index){
  const count=[2,1,3] as const;
  const n=count[chosen];
  return {size:n,units:codes.slice(0,n),symbols:symbols.slice(0,n),bytes:chosen===1?1:chosen===2?5:4};
}
export function normalizedText(decomposed:boolean){
  const source='A\u0308';
  const value=source.normalize(decomposed?'NFD':'NFC');
  return {value,codes:[...value].map(ch=>'U+'+ch.charCodeAt(0).toString(16).toUpperCase().padStart(4,'0'))};
}
export function compareUnit(chosen:Index,compose:boolean){
  const text=chosen===2?'Å':normalizedText(chosen===0&&!compose).value;
  const unit=text.charCodeAt(0);
  const reference='Ä'.charCodeAt(0);
  const order=unit<reference?1:unit===reference?2:3;
  return {text,unit,reference,order,symbol:order===2?'=':order===1?'<':'>'};
}
export function numberExample(chosen:Index){
  const group=chosen===2?'':chosen?'.':',';
  const decimal=chosen===1?',':'.';
  const preview='1'+group+'234'+decimal+'50';
  return {group,decimal,preview,capacity:preview.length+1};
}
export function localTime(chosen:Index,minutes=30){
  const bias=biases[chosen];
  const local=minutes-bias;
  const day=local<0?'31 Dec 2024':'1 Jan 2025';
  const clock=(local+1440)%1440;
  const hour=String(Math.floor(clock/60)).padStart(2,'0');
  return {bias,day,time:hour+':'+String(clock%60).padStart(2,'0'),local};
}
export function textResult({chosen,scene}:Drawing<'text'>){
  const count=(n:number,unit:string)=>n+' '+unit+(n===1?'':'s');
  switch(scene){
    case 'bstr':{
      const {units,bytes}=textUnits(true,chosen);
      return count(units,'unit')+' · '+bytes+' data bytes';
    }
    case 'latin':{
      const {units}=textUnits(false,chosen);
      return count(units,'letter')+' · '+count(units+1,'element');
    }
    case 'wide':{
      const {size,symbols}=conversion(chosen);
      return count(size,'wide element')+' · '+symbols.join(' ');
    }
    case 'form':{
      if(chosen===2)return;
      const {value,codes}=normalizedText(chosen===1);
      return value+' · '+codes.join(' ')+' · '+count(value.length,'unit');
    }
    case 'ordinal':{
      const {unit,order}=compareUnit(chosen,false);
      return order+' · U+'+unit.toString(16).toUpperCase().padStart(4,'0')+
        ['',' precedes ',' matches ',' follows '][order]+'U+00C4';
    }
    case 'number':{
      const {preview,capacity}=numberExample(chosen);
      return preview+' · '+capacity+' required';
    }
    case 'local':{
      const {day,time}=localTime(chosen);
      return day+' · '+time;
    }
  }
}
