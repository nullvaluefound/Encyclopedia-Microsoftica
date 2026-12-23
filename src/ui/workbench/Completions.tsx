import type { KeyboardEvent } from 'react';
import type { Suggestion } from '../../application/program-assist.ts';
import { compareStatement } from '../../application/program-comparison.ts';
import type { Language } from '../../domain/simulation/recognizer.ts';
import { marked } from './Fragments';
import { Icon } from './Icon';

export function Completions({items,language,accept,close}:{
  items:Suggestion[];language:Language;accept(value:Suggestion):void;close():void;
}){
  const first=items[0];
  if(!first)return null;
  const line=first.selection.line;
  function keys(e:KeyboardEvent){
    if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
    const buttons=Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>('.call-completion'));
    const at=buttons.indexOf(e.target as HTMLButtonElement);
    if(at<0)return;
    e.preventDefault();
    const next=e.key==='Home'?0:e.key==='End'?buttons.length-1:(at+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length;
    buttons[next]?.focus();
  }
  return <section className="call-suggestions" aria-label="Suggested calls" onKeyDown={keys}>
    <div><span role="status">{items.length} {items.length===1?'suggestion':'suggestions'} · Replace line {line} · Alt + ↓</span>
      <button type="button" aria-label="Dismiss suggestions" title="Dismiss suggestions (Esc)" onClick={close}><Icon name="close" size={15}/></button>
    </div>
    {items.map(item=>{
      const {call}=item;
      const form=compareStatement(call,language,call.fields.map(f=>f.value));
      return <button type="button" key={call.op} className="call-completion"
        aria-label={'Complete '+call.name+' · '+call.label+' on line '+line} onClick={()=>accept(item)}>
        <span><b>{call.label}</b><small>{call.fields.map(f=>f.name+' '+f.min+'–'+f.max).join(' · ')}</small></span>
        <code>{marked(form)}</code>
      </button>;
    })}
  </section>;
}
