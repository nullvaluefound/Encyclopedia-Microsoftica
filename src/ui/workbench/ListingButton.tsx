import { createContext, useContext } from 'react';
import type { Language } from '../../domain/simulation/recognizer.ts';
import { dialogOpener } from './focus';
import { Icon } from './Icon';
import { useBench } from './session';

export type ListingTarget={id?:string|undefined;language?:Language|undefined;result?:string};
export const ListingBrowser=createContext<((target:ListingTarget)=>void)|undefined>(undefined);
export const listingNames:Record<Language,string>={c:'C++',python:'Python',csharp:'C#',rust:'Rust',powershell:'PowerShell'};

export function ListingButton({browse=false,language,before}:{browse?:boolean;language?:Language;before?():void}){
  const {atlas}=useBench();
  const open=useContext(ListingBrowser);
  const rows=atlas.directory.catalog?.listings;
  const id=browse?undefined:atlas.workflow.id;
  if(!open||!rows?.length||(!browse&&!rows.some(item=>'workflow.'+item.topic===id)))return null;
  return <button type="button" className={browse?'browse-listings':'open-listing'} aria-haspopup="dialog"
    onClick={dialogOpener(()=>{before?.();open({id,language});})}>
    <Icon name="code" size={16}/>
    {browse?<span>Complete examples<small>{rows.length} examples · {Object.keys(listingNames).length} languages · Windows output</small></span>:
      'Complete '+(language?listingNames[language]+' ':'')+'example'}
    <Icon name="next" size={15}/>
  </button>;
}

export function RecordedResult(){
  const {atlas,state,current}=useBench();
  const open=useContext(ListingBrowser);
  const lab=atlas.chapter?.lab;
  const run=state.labResult;
  if(!open||!lab||!run?.outcome||state.stale)return null;
  const calc=lab.calculation;
  if(calc&&'factor' in calc&&run.ir.factor!==String(calc.factor.initial))return null;
  const option=lab.options.find(o=>o.value===run.ir.argument);
  const id=atlas.workflow.id;
  const item=atlas.directory.catalog?.listings.find(row=>'workflow.'+row.topic===id);
  const label=option?.label;
  const match=label&&item?.results.find(r=>r.preset===label);
  if(!item||!match||!label)return null;
  const language=atlas.example(current.exampleId).language;
  return <button type="button" className="recorded-result" aria-haspopup="dialog"
    title={'Compare with the complete '+listingNames[language]+' example'}
    onClick={dialogOpener(()=>open({id,language,result:label}))}>
    <Icon name="terminal" size={16}/>
    <span>
      <small>Recorded output · {listingNames[language]}</small>
      <code>{match.text}</code>
      {match.difference&&<strong>Simulator differs · {match.difference.model}</strong>}
    </span>
    <Icon name="next" size={15}/>
  </button>;
}
