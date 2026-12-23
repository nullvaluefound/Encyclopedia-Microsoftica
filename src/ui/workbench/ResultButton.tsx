import { createContext, useContext } from 'react';
import type { ResultTarget } from '../../domain/results.ts';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export const ResultBrowser=createContext<((target:ResultTarget)=>void)|undefined>(undefined);

export function ResultButton(){
  const show=useContext(ResultBrowser);
  const {atlas}=useBench();
  if(!show)return null;
  return <button type="button" className="text-link" aria-haspopup="dialog"
    onClick={dialogOpener(()=>show({query:'',topic:atlas.workflow.id}))}>
    <Icon name="list" size={16}/>Compare outcomes
  </button>;
}
