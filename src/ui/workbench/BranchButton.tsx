import { createContext, useContext } from 'react';
import { dialogOpener } from './focus';
import { Icon } from './Icon';

type Target={component:string;topic:string;edge?:string};
type MapAccess={open(item?:Target):void;started:boolean};
export const BranchAccess=createContext<MapAccess|undefined>(undefined);
export function BranchButton({target,fromCurrent=false,close}:{target:Target;fromCurrent?:boolean;close?():void}){
  const action=useContext(BranchAccess);
  if(!action)return null;
  const resume=action.started&&fromCurrent;
  return <button type="button" className="branches-open text-link" aria-haspopup="dialog"
    onClick={dialogOpener(()=>{close?.();action.open(resume?undefined:target);})}>
    <Icon name="graph" size={16}/>{resume?'Resume branch map':'Branch map'}
  </button>;
}
