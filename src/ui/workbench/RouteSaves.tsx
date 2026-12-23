import { useState } from 'react';
import type { Hop } from '../../domain/connections.ts';
import { fitsLibrary } from '../../domain/learning.ts';
import { findWalk, nextWalkKey, walkOf, walkKind } from '../../domain/saved-walk.ts';
import { Dialog } from './Controls';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { Saved } from './Saved';
import { useBench } from './session';
import '../styles/route-saves.css';

// Save the chosen links only. The endpoint query, unchosen next steps,
// undo history, player position and other personal work stay in this tab.
export function RouteSaves({hops,close}:{hops:Hop[]|undefined;close():void}){
  const {atlas,state,dispatch,saving,saved}=useBench();
  const [browsing,show]=useState(false);
  if(!atlas.directory.catalog)return null;
  const items=state.study.artifacts;
  const walk=hops&&walkOf(hops);
  const id=walk&&findWalk(items,walk);
  const count=Object.values(items).filter(item=>item.walk).length;
  const full=walk&&!id&&!fitsLibrary(atlas,{...items,[nextWalkKey(items)]:{
    walk,bookmark:true,note:'',fallback:walk.origin,
  }});
  const status=saving?'Saving…':saved.mode==='unsaved'?'Save failed':saved.mode==='durable'||saved.mode==='migrated'?'Saved locally':'In this tab';
  return <div className="route-saves">
    {walk&&<button type="button" className="store-walk" data-saved={!!id} aria-disabled={!!id||full}
      onClick={()=>{if(!id&&!full)dispatch({type:'save-route',walk});}}>
      <Icon name={id?'check':'bookmark'} size={15}/>{id?'Route saved':'Save route'}
    </button>}
    {(count>0||browsing)&&<button type="button" className="text-link" aria-haspopup="dialog"
      onClick={dialogOpener(()=>show(true))}><Icon name="route" size={16}/>Saved routes ({count})</button>}
    {id&&<small aria-live="polite">{status}</small>}
    {full&&<small className="warning">Free some space in Bookmarks to save this route.</small>}
    {browsing&&<Dialog title="Saved routes" close={()=>show(false)}>
      <Saved page="bookmarks" routeList={walkKind} close={()=>{show(false);close();}}/>
    </Dialog>}
  </div>;
}
