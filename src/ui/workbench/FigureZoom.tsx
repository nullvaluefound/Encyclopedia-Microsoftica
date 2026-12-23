import { useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Icon } from './Icon';
import '../styles/figure-zoom.css';

type Props={title:string;summary:string;notes:string;children:ReactNode};

// The simulation owns one live diagram. Move its portal host into a native
// modal so selected samples, drag positions and expanded details survive.
export function FigureZoom({title,summary,notes,children}:Props) {
  const [surface]=useState(()=>{
    const element=document.createElement('div');
    element.className='model-picture';
    return element;
  });
  const trigger=useRef<HTMLButtonElement>(null);
  const frame=useRef<HTMLDivElement>(null);
  const enlarged=useRef<HTMLDivElement>(null);
  const modal=useRef<HTMLDialogElement>(null);
  const name=useId();
  const [open,show]=useState(false);
  useLayoutEffect(()=>{
    const inline=frame.current;
    const display=enlarged.current;
    const dialog=modal.current;
    if(!inline||!display||!dialog)return;
    if(open){
      inline.style.height=inline.offsetHeight+'px';
      display.append(surface);
      dialog.showModal();
      dialog.scrollTop=0;
    }else{
      inline.append(surface);
      inline.style.removeProperty('height');
      if(dialog.open){
        dialog.close();
        trigger.current?.focus({preventScroll:true});
        trigger.current?.scrollIntoView({block:'nearest'});
      }
    }
  },[open,surface]);
  return <>
    <button type="button" className="large-figure" ref={trigger} aria-haspopup="dialog"
      title="Enlarge result diagram" aria-label="Enlarge result diagram" onClick={()=>show(true)}>
      <Icon name="expand" size={16}/>
    </button>
    <div className="figure-slot" ref={frame}/>
    <dialog className="figure-dialog" ref={modal} aria-labelledby={name}
      onCancel={e=>{e.preventDefault();show(false);}}>
      <div className="bar"><h2 id={name}>{title}</h2>
        <button type="button" aria-label="Close" onClick={()=>show(false)}><Icon name="close"/></button>
      </div>
      <small>Simulation only · {summary}</small>
      <div className="figure-stage" ref={enlarged}/>
      <p>{notes}</p>
      <button type="button" className="text-link" onClick={()=>show(false)}><Icon name="back"/>Return to simulator</button>
    </dialog>
    {createPortal(children,surface)}
  </>;
}
