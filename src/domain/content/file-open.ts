import type { Mapping } from '../simulation/recognizer.ts';

// File-open-specific links are part of the teaching contract. The compiler
// checks each referenced claim, the participant it explains and its event.
export const teachingLinks = {
  call:        ['claim.createfilew-contract', 'component.createfilew'],
  path:        ['claim.path-resolution',      'component.object-manager'],
  read:        ['claim.access-token',         'component.access-checks'],
  share:       ['claim.shared-read',          'component.createfilew'],
  disposition: ['claim.open-existing',        'component.createfilew'],
  result:      ['claim.completion',           'component.completion'],
} as const satisfies Record<Mapping | 'result', readonly [string, string]>;
export type TeachingLink = keyof typeof teachingLinks;
export const inputLinks: Mapping[] = ['call','path','read','share','disposition'];

export const fileGuide = {
  input:'Keep the read access and open-existing disposition. Change the local sample name or choose whether another compatible reader can share the file.',
  result:'The simulated open succeeds for the existing sample. Compare how the sharing argument affects another reader while the first handle remains open. No operating system handle is created.',
};

// Each field's first choice is the authored baseline. The other choices
// explain why this workflow cannot be replayed under different assumptions.
export const fileConditions = [
  {label:'Target', choices:[
    {name:'Existing local file'},
    {name:'Remote share', exclusion:'exclusion.network'},
    {name:'Reparse point', exclusion:'exclusion.reparse'},
    {name:'Missing file', reason:'The first open uses OPEN_EXISTING and assumes an existing target. This sequence has no failure path for a missing file.'},
  ]},
  {label:'Completion', choices:[
    {name:'Synchronous'},
    {name:'Overlapped I/O', exclusion:'exclusion.async'},
  ]},
  {label:'Lower drivers', choices:[
    {name:'Work required'},
    {name:'No work required', reason:'This sequence includes a handoff from the file system to lower drivers. A request completed at a higher layer would need a different sequence.'},
  ]},
] satisfies {label:string;choices:{name:string;exclusion?:string;reason?:string}[]}[];

export const relatedTopics:Record<string,string> = {
  'exclusion.network':'workflow.sharing',
  'exclusion.async':'workflow.completion-ports',
  'exclusion.cache':'workflow.caching',
  'exclusion.filters':'workflow.drivers',
};

export function fileLimits(selections:readonly number[], exclusions:readonly {id:string;rationale:string}[]) {
  return fileConditions.flatMap((field,i)=>{
    const index = selections[i] ?? 0;
    if (index===0) return [];
    const option = field.choices[index];
    const exclusion = exclusions.find(item=>item.id===option?.exclusion);
    return [{label:field.label, reason:option?.reason ?? exclusion?.rationale ?? 'Only the reference scenario is available.'}];
  });
}

// In this pack “desktop” means the desktop API family. Its declared targets
// include desktop applications running on the supported Server editions.
function targets(families: readonly string[]) {
  return families.flatMap((family) => family === 'Windows desktop'
    ? ['Windows 10', 'Windows 11', 'Windows Server'] : [family]);
}

export function coversFamilies(available: readonly string[], requested: readonly string[]) {
  const supported = new Set(targets(available));
  return targets(requested).every((target) => supported.has(target));
}
