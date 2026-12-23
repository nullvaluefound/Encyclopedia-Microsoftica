import { useState } from 'react';
import { canWrite, fitsNote } from '../../domain/learning.ts';
import type { SavedWalk } from '../../domain/saved-walk.ts';
import { Dialog } from './Controls';
import { focusAfterOpen } from './focus';
import { GuideButton } from './GuideButton';
import { Icon } from './Icon';
import { RoutePlayer } from './RoutePlayer';
import { useBench } from './session';
import '../styles/route-saves.css';

export function RouteReplay({id,route,start,back,leave}:{
  id:string;route:SavedWalk;start:number;back():void;leave():void;
}){
  const {atlas,dispatch,state,saving,saved}=useBench();
  const [at,move]=useState(start);
  const [note,edit]=useState(false);
  const [problem,warn]=useState('');
  const item=state.study.artifacts[id];
  if(!item?.walk)return null;
  const status=saving?'Saving…':saved.mode==='unsaved'?'Save failed':saved.mode==='durable'||saved.mode==='migrated'?'Saved locally':'In this tab';
  return <Dialog title="Saved study route" close={back}>
    <RoutePlayer hops={route.hops} index={at} select={move} leave={back} backLabel="Back to saved items"
      open={(topic,selectedId,where)=>{
        leave();
        dispatch({type:'topic',id:topic,selectedId,pane:where==='map'?'architecture':'context',tab:where==='evidence'?'Sources':'Overview'});
        if(where==='map')dispatch({type:'view',projection:'layer'});
        focusAfterOpen(where==='map'?'map':'context');
      }}>
      <div className="route-notes">
        <div className="actions">
          <button type="button" aria-expanded={note} onClick={()=>edit(!note)}>
            <Icon name="note" size={16}/>{item.note?'Edit route note':'Add route note'}</button>
          <GuideButton label="Route guide" selection={{title:'Saved study route',ids:[id]}}/>
          <small aria-live="polite">{status}</small>
        </div>
        {note?<label>Private route note
          <textarea value={item.note} maxLength={2000} rows={3} spellCheck={false} dir="auto"
            onChange={event=>{
              const text=event.target.value;
              if(!fitsNote(text)){warn('Too many escaped characters. This edit was skipped.');return;}
              if(!canWrite(atlas,state.study.artifacts,id,text)){warn('Your library is full. This edit was skipped.');return;}
              warn('');
              dispatch({type:'route-note',id,note:text});
            }}/>
          {problem&&<small role="alert">{problem}</small>}
          <small>{item.note.length} / 2000 · Excluded from guides unless selected</small>
        </label>:item.note?<p dir="auto" className="note">{item.note}</p>:null}
      </div>
    </RoutePlayer>
  </Dialog>;
}
