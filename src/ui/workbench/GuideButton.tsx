import { lazy, useState } from 'react';
import { createPortal } from 'react-dom';
import type { GuideSelection } from '../../domain/study-guide.ts';
import { Dialog, Enhancement } from './Controls';
import { Icon } from './Icon';
import { dialogOpener } from './focus';

const StudyGuide=lazy(()=>import('./StudyGuide'));

export function GuideButton({selection,label='Study guide',beforeOpen}:{selection:GuideSelection;label?:string;beforeOpen?():void}){
  const [active,show]=useState(false);
  const host=document.getElementById('top');
  return <>
    <button type="button" className="guide-trigger" aria-haspopup="dialog" onClick={dialogOpener(()=>{beforeOpen?.();show(true);})}>
      <Icon name="book" size={16}/>{label}
    </button>
    {active&&host&&createPortal(
      <Dialog title="Study guide" close={()=>show(false)}>
        <Enhancement loading={<p role="status">Preparing guide…</p>}
          fallback={<p role="alert">The guide could not load. The article and saved items are still available.</p>}>
          <StudyGuide selection={selection}/>
        </Enhancement>
      </Dialog>,host)}
  </>;
}
