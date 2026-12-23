import { useMemo, useState } from 'react';
import { savedCounts,type SavedScope } from '../../domain/library.ts';
import { Dialog } from './Controls';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { Saved } from './Saved';
import { useBench } from './session';

// Use the same records, topic filter and recovery rules as the main library.
// Merely opening the list must not change the selected topic or study.
export function PathLibrary({scope,exit,topic=false}:{scope:SavedScope;exit?():void;topic?:boolean}){
  const {atlas,state}=useBench();
  const [visible,show]=useState(false);
  const {artifacts}=state.study;
  const {bookmarks,notes,total}=useMemo(()=>savedCounts(atlas,artifacts,scope),[atlas,artifacts,scope]);
  const name=topic?'Saved in this topic':'Saved in this path';
  return <>
    <button type="button" className="path-saved" aria-haspopup="dialog" onClick={dialogOpener(()=>show(true))}>
      <Icon name="bookmark" size={17}/>
      <span><strong>{name} · {total}</strong>
        <small>{bookmarks} {bookmarks===1?'bookmark':'bookmarks'} · {notes} {notes===1?'note':'notes'}</small>
      </span>
      <Icon name="next" size={16}/>
    </button>
    {visible&&<Dialog title={name} close={()=>show(false)}>
      <Saved page="saved" scope={scope} close={()=>{show(false);exit?.();}}/>
    </Dialog>}
  </>;
}
