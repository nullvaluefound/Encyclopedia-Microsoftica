import { createContext, useContext } from 'react';
import { dialogOpener } from './focus';
import { Icon } from './Icon';

export const SourceBrowser=createContext<((url:string)=>void)|undefined>(undefined);

export function SourceButton({url}:{url:string}){
  const open=useContext(SourceBrowser);
  if(!open)return null;
  return <button type="button" aria-haspopup="dialog" className="text-link" onClick={dialogOpener(()=>open(url))}>
    <Icon name="list" size={16}/>Find uses of this source
  </button>;
}
