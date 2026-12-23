import {createContext,useContext} from 'react';
import {dialogOpener} from './focus';
import {Icon,type Glyph} from './Icon';
import {useBench} from './session';

import {experiments,experimentNames,type Experiment} from '../../domain/experiments.ts';
export {experiments,experimentNames,type Experiment};
export const symbols={cpu:'chip',memory:'ram',io:'clock',messages:'pc',pen:'pen'} as const satisfies Record<Experiment,Glyph>;
export const Experiments=createContext<((name:Experiment)=>void)|undefined>(undefined);

export function ExperimentButton({component,browse=false}:{component?:string;browse?:boolean}){
  const {atlas}=useBench();
  const open=useContext(Experiments);
  const topic=atlas.chapter?.id;
  const key=browse?'cpu':experimentNames.find(name=>component?
    experiments[name].components.includes(component.slice('component.'.length)):
    !!topic&&experiments[name].topics.includes(topic));
  if(!open||!key||!atlas.directory.catalog?.chapters.some(row=>row.id==='threads'))return null;
  const entry=experiments[key];
  return <button type="button" aria-haspopup="dialog" className={browse?'program-entry experiment-open':'text-link experiment-open'}
    onClick={dialogOpener(()=>open(key))}>
    <Icon name={symbols[key]} size={browse?22:16}/>
    {browse?<span><b>Interactive experiments</b><small>Try CPU schedules, memory, overlapped reads, GDI drawing and window messages</small></span>:
      <span>{entry.title}</span>}<Icon name="next" size={15}/>
  </button>;
}
