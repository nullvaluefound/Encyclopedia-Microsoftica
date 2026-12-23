import {useEffect,useRef} from 'react';
import type {EditorProps} from '../../application/ports.ts';

export function PlainProgram(props:EditorProps){
  const field=useRef<HTMLTextAreaElement>(null);
  const {jump}=props;
  useEffect(()=>{
    const input=field.current;
    const n=props.followLine;
    if(!input||!n)return;
    const h=parseFloat(getComputedStyle(input).lineHeight);
    if(h*(n-1)<input.scrollTop||h*n>input.scrollTop+input.clientHeight-16)input.scrollTop=Math.max(0,h*(n-2));
  },[props.followLine]);
  useEffect(()=>{
    if(jump&&field.current){
      field.current.focus();
      field.current.setSelectionRange(jump.start,jump.end);
    }
  },[jump]);
  return <textarea ref={field} wrap="off" aria-label={props.label} aria-description={props.issue||props.description}
    aria-invalid={!!props.issue} spellCheck={false} autoComplete="off" autoCapitalize="off"
    value={props.text} onChange={e=>{
      const before=e.currentTarget.value.slice(0,e.currentTarget.selectionStart);
      props.change(e.currentTarget.value);
      props.locate(before.split('\n').length,before.length-before.lastIndexOf('\n'));
    }}
    onSelect={e=>{
      const before=e.currentTarget.value.slice(0,e.currentTarget.selectionStart);
      props.locate(before.split('\n').length,before.length-before.lastIndexOf('\n'));
    }}/>;
}
