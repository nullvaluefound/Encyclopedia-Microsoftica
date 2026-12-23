import type { Drawing } from './illustration.ts';

export const features=['Editor','Templates','Examples'] as const;
export const states=['installed locally','advertised','absent'] as const;
export const packages=['Installed','InstallPending','Removed'] as const;
export const imageNotes=['installed','unfinished','metadata remains'] as const;
export const installs=[
  {errors:false,restart:false},
  {errors:false,restart:true},
  {errors:true,restart:false},
] as const;
export const checks=[
  {saved:1,canceled:false},
  {saved:1,canceled:true},
  {saved:3,canceled:false},
] as const;
export function recoveryAction(saved:number,canceled:boolean){
  return canceled?'stop':saved===3?'report success':'continue';
}
export function setupResult({scene,chosen}:Drawing<'setup'>){
  switch(scene){
    case 'features':return features[chosen]+' · '+states[chosen];
    case 'parent':return 'DismState'+packages[chosen]+' · '+imageNotes[chosen];
    case 'summary':{
      const {errors,restart}=installs[chosen];
      return (errors?'Errors':'Success')+' · restart '+String(restart);
    }
    case 'recovery':{
      const {saved,canceled}=checks[chosen];
      return saved+' of 3 saved · '+recoveryAction(saved,canceled);
    }
  }
}
