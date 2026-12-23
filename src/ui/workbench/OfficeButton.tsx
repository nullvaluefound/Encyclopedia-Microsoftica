import {createContext,useContext} from 'react';
import {locate,type OfficePosition} from '../../domain/office.ts';
import {dialogOpener} from './focus';
import {Icon} from './Icon';
import {useBench} from './session';

export const OfficeTarget=createContext<((target?:OfficePosition)=>void)|undefined>(undefined);

export function OfficeButton({component}:{component?:string}){
  const {atlas}=useBench();
  const show=useContext(OfficeTarget);
  const scenarios=atlas.directory.catalog?.infrastructure;
  if(!show||!scenarios?.length)return null;
  for(const entry of scenarios){
    const target=locate(entry,s=>s.topic===atlas.chapter?.id&&(!component||'component.'+s.component===component));
    if(target)return <button type="button" className="text-link" aria-haspopup="dialog" title={entry.question} onClick={dialogOpener(()=>show(target))}>
      <Icon name="network" size={16}/>Infrastructure
    </button>;
  }
  return null;
}
