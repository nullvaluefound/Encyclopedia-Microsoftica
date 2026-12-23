import {useContext,useLayoutEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {activityHash,readActivity,localAddress,type Activity} from '../../application/activity-link.ts';
import {activityNames} from '../../application/link-preview.ts';
import {Dialog,DialogCommands} from './Controls';
import {dialogOpener} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';
import '../styles/activity-link.css';

function Address({name,caption,url,close}:{name:string;caption:string;url:string;close():void}){
  const field=useRef<HTMLInputElement>(null);
  const [status,say]=useState('');
  const portable=location.protocol==='file:';
  useLayoutEffect(()=>{
    const input=field.current;
    if(!input)return;
    input.focus({preventScroll:true});
    input.select();
  },[]);
  async function copy(){
    try{
      await navigator.clipboard.writeText(url);
      say(portable?'Fragment copied.':'Address copied.');
    }catch{
      field.current?.focus();
      field.current?.select();
      say('Copy the selected text using your keyboard or browser menu.');
    }
  }
  return <Dialog title="Local activity link" close={close}>
    <div className="activity-address">
      <small>{name}</small>
      <h3>{caption}</h3>
      <p>{portable?'Paste this fragment into atlas search in any copy. Choose the result to open it in that tab.':
        'Paste this address into atlas search here or open it in your browser. For a different copy, paste just the part starting with #/.'}</p>
      <label>{portable?'Activity fragment':'Activity address'}
        <input ref={field} readOnly spellCheck={false} value={url} onFocus={e=>e.currentTarget.select()}
          onClick={e=>e.currentTarget.select()}/>
      </label>
      <div className="actions">
        <button type="button" className="primary" onClick={()=>void copy()}><Icon name="copy" size={16}/>Copy {portable?'fragment':'address'}</button>
        <span role="status">{status}</span>
      </div>
      <p>Only the published activity is linked. Drafts, notes, answers and results stay private. A draft already open in that tab takes priority.</p>
    </div>
  </Dialog>;
}

// Render the trigger next to Close even when its content was loaded
// lazily. The owner of the activity supplies its current selection.
export function ActivityLink({to,pause}:{to:Activity;pause?():void}){
  const target=useContext(DialogCommands);
  const {atlas}=useBench();
  const [show,open]=useState(false);
  if(!target)return null;
  const hash=activityHash(to);
  const dest=readActivity(atlas.directory,hash);
  if(!dest)return null;
  return <>
    {createPortal(<button className="activity-link-button" type="button" title="Local activity link"
      aria-label="Local activity link" aria-haspopup="dialog"
      onClick={dialogOpener(()=>{pause?.();open(true);})}>
      <Icon name="link" size={18}/><span>Local link</span>
    </button>,target)}
    {show&&<Address name={activityNames[to.type]} caption={dest.caption} url={localAddress(location,hash)} close={()=>open(false)}/>}
  </>;
}
