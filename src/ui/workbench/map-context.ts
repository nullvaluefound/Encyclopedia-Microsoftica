import { createContext, useContext, type Dispatch } from 'react';
import type { State, Intent } from '../../application/workbench.ts';
import type { Atlas } from '../../domain/atlas.ts';

// Shared by the independently verified opening maps and the full session.
// Diagram controls never need storage, history or editor capabilities.
export type MapContext = {
  landing:boolean;
  atlas:Atlas; state:State; current:State['study']['context']; active:number; dispatch:Dispatch<Intent>;
};
const context=createContext<MapContext|null>(null);
export const MapProvider=context.Provider;
export function useMap(){
  const value=useContext(context);
  if(!value)throw new Error('Map provider is missing.');
  return value;
}
